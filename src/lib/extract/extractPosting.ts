// Turns posting text into a validated PostingExtraction.
// The actual Gemini call is passed in (`generate`), so this logic is testable without the network.
import { normalizeIsoDate } from "../dates";
import { inferApplicationWindow } from "./applicationPeriod";
import { PostingExtractionSchema, type PostingExtraction } from "../schema";
import { buildPrompt, PROMPT_VERSION, type PageContext } from "./prompt";

/** A posting image, base64-encoded (no data: prefix). */
export type ImageInput = { mimeType: string; data: string };
/** Sends a prompt (plus an optional image) to the model and returns its raw JSON text. */
export type Generate = (prompt: string, image?: ImageInput) => Promise<string>;

export type ExtractError = "quota" | "busy" | "invalid_response" | "ai_error";
export type ExtractResult =
  | { ok: true; data: PostingExtraction; raw: string; promptVersion: string }
  | { ok: false; error: ExtractError; message: string };

export async function extractPosting(text: string, generate: Generate, todayIso: string, page: PageContext = {}, image?: ImageInput): Promise<ExtractResult> {
  let raw: string;
  try {
    // image only → the image is the posting; text + image (a post with its poster) → read both together
    const postingText = !image
      ? text
      : text.trim()
        ? `${text}

(The post also has the attached image. Read every piece of text in it too: it often holds the dates, requirements or how to apply that the text above leaves out. Use what both say.)`
        : "(The posting is the attached image. Read every piece of text in it.)";
    raw = await generate(buildPrompt(postingText, todayIso, page), image);
  } catch (e) {
    const status = (e as { status?: number })?.status;
    if (status === 429) return { ok: false, error: "quota", message: "ใช้โควตา Gemini ฟรีหมดชั่วคราว ลองใหม่อีกสักครู่" };
    if (status === 503) return { ok: false, error: "busy", message: "Gemini มีคนใช้เยอะ ลองใหม่อีกครั้ง" };
    return { ok: false, error: "ai_error", message: "เรียก Gemini ไม่สำเร็จ" };
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "invalid_response", message: "Gemini ตอบกลับไม่ใช่ JSON" };
  }
  const parsed = PostingExtractionSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "invalid_response", message: "Gemini ตอบกลับไม่ตรงรูปแบบ" };

  // Safety net on top of the prompt: dates must be real YYYY-MM-DD (BE years converted);
  // anything else becomes null and is flagged for the user to check.
  const data = { ...parsed.data, uncertainFields: [...parsed.data.uncertainFields] };
  for (const field of ["applyOpen", "applyClose"] as const) {
    const before = data[field];
    const after = normalizeIsoDate(before);
    data[field] = after;
    if (before !== null && after === null && !data.uncertainFields.includes(field)) data.uncertainFields.push(field);
  }
  // Safety net: the prompt's month-range rule ("November - December" → next Dec 31) is sometimes skipped
  // by the model; apply it here when the closing date came back empty. Always flagged for the user.
  if (!data.applyClose && text.trim()) {
    const window = inferApplicationWindow(text, todayIso);
    if (window) {
      data.applyClose = window.close;
      if (!data.applyOpen) data.applyOpen = window.open;
      for (const f of ["applyOpen", "applyClose"] as const) if (!data.uncertainFields.includes(f)) data.uncertainFields.push(f);
    }
  }
  return { ok: true, data, raw, promptVersion: PROMPT_VERSION };
}
