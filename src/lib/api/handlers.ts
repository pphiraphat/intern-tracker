// Request handling for the API routes, kept free of Next.js so it can be unit-tested.
// Each handler validates its input with Zod and returns { status, body }.
import { z } from "zod";
import type { CalendarApi } from "../calendar/api";
import { reconcileCalendar, type ReconcileResult } from "../calendar/reconcile";
import type { ExtractResult, ImageInput } from "../extract/extractPosting";
import type { FetchResult } from "../fetchPage";
import { mapExtractionToApplication } from "../mapExtraction";
import { PostingExtractionSchema } from "../schema";
import type { SheetsApi } from "../sheets/api";
import { appendApplication, deleteApplication, findByUrl, getApplication, listApplications, updateApplication } from "../sheets/applications";
import { getDetails, logExtraction, saveDetails } from "../sheets/system";
import { APPLY_CHANNELS, PROGRAM_TYPES, STATUSES } from "../types";

export type HandlerResult = { status: number; body: unknown };

/** Optional Google Calendar sync. appUrl (this site's origin) goes into event descriptions as an edit link. */
export type CalendarDeps = { api: CalendarApi; appUrl: string | null } | null | undefined;

/**
 * Runs a calendar step without letting it break the save: the Sheet is the source of truth,
 * so a calendar error is logged and reported as { calendar: "failed" }, and the request still succeeds.
 */
export async function calendarStep(calendar: CalendarDeps, step: (c: NonNullable<CalendarDeps>) => Promise<ReconcileResult>): Promise<{ calendar?: "failed" }> {
  if (!calendar) return {};
  try {
    const r = await step(calendar);
    return r.failed ? { calendar: "failed" } : {};
  } catch (e) {
    console.error("[calendar] sync failed:", e instanceof Error ? e.message : e);
    return { calendar: "failed" };
  }
}
const MAX_TEXT = 50_000;
/** Image types Gemini reads. The page shrinks images before upload; this is the server-side cap (~4 MB file). */
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"] as const;
export const MAX_IMAGE_BASE64 = 5_600_000;
/** What the extraction log stores as "source text" for an image (the image itself is not kept). */
export const IMAGE_SOURCE_TEXT = "(รูปภาพ — ไม่ได้เก็บไฟล์)";

const FETCH_MESSAGES: Record<Exclude<FetchResult, { ok: true }>["reason"], string> = {
  invalid_url: "ลิงก์ไม่ถูกต้อง",
  fetch_failed: "เปิดลิงก์นี้ไม่ได้ — คัดลอกข้อความประกาศมาวางแทน",
  too_short: "หน้านี้แทบไม่มีข้อความ (อาจต้องเปิดด้วยเบราว์เซอร์) — คัดลอกข้อความประกาศมาวางแทน",
  login_wall: "หน้านี้ต้องล็อกอินก่อน — คัดลอกข้อความประกาศมาวางแทน",
};

// ---------- POST /api/extract ----------

const ExtractBody = z.discriminatedUnion("kind", [
  // url/title: optional page context (sent by the Chrome extension along with the page's text);
  // image: the post's picture (a poster), read together with the text
  z.object({
    kind: z.literal("text"),
    text: z.string(),
    url: z.string().optional(),
    title: z.string().optional(),
    image: z.object({ mimeType: z.string(), data: z.string() }).optional(),
  }),
  z.object({ kind: z.literal("url"), url: z.string() }),
  z.object({ kind: z.literal("image"), mimeType: z.string(), data: z.string() }),
]);

function checkImage({ mimeType, data }: { mimeType: string; data: string }): HandlerResult | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(mimeType)) return { status: 400, body: { error: "bad_image", message: "รองรับเฉพาะรูป PNG, JPG, WebP หรือ HEIC" } };
  if (!data || data.length > MAX_IMAGE_BASE64) return { status: 400, body: { error: "too_large", message: "รูปใหญ่เกินไป (เกิน 4 MB)" } };
  return null;
}

export async function handleExtract(
  body: unknown,
  deps: {
    fetchPage: (url: string) => Promise<FetchResult>;
    extract: (text: string, page: { url: string | null; title: string | null }, image?: ImageInput) => Promise<ExtractResult>;
    modelUsed?: () => string;
  },
): Promise<HandlerResult> {
  const parsed = ExtractBody.safeParse(body);
  if (!parsed.success) return { status: 400, body: { error: "bad_request", message: "ข้อมูลที่ส่งมาไม่ถูกต้อง" } };

  let text: string;
  let postingUrl: string | null = null;
  let pageTitle: string | null = null;
  let image: ImageInput | undefined;
  if (parsed.data.kind === "image") {
    const bad = checkImage(parsed.data);
    if (bad) return bad;
    image = { mimeType: parsed.data.mimeType, data: parsed.data.data };
    text = IMAGE_SOURCE_TEXT;
  } else if (parsed.data.kind === "url") {
    postingUrl = parsed.data.url.trim();
    const page = await deps.fetchPage(postingUrl);
    if (!page.ok) return { status: 422, body: { error: page.reason, message: FETCH_MESSAGES[page.reason] } };
    text = page.text;
    pageTitle = page.title || null;
  } else {
    text = parsed.data.text.trim();
    const pageUrl = parsed.data.url?.trim();
    if (pageUrl && /^https?:\/\//i.test(pageUrl)) postingUrl = pageUrl;
    pageTitle = parsed.data.title?.trim().slice(0, 300) || null;
    if (!text) return { status: 400, body: { error: "empty", message: "วางลิงก์หรือข้อความประกาศก่อน" } };
    if (text.length > MAX_TEXT) return { status: 400, body: { error: "too_long", message: "ข้อความยาวเกินไป (เกิน 50,000 ตัวอักษร)" } };
    if (parsed.data.image) {
      const bad = checkImage(parsed.data.image);
      if (bad) return bad;
      image = parsed.data.image;
    }
  }

  // an image alone is the whole posting (no text to read); text + image are read together
  const result = await deps.extract(parsed.data.kind === "image" ? "" : text, { url: postingUrl, title: pageTitle }, image);
  if (!result.ok) return { status: 502, body: { error: result.error, message: result.message } };
  return {
    status: 200,
    body: {
      extraction: result.data,
      application: mapExtractionToApplication(result.data, postingUrl),
      sourceType: parsed.data.kind,
      sourceText: text,
      raw: result.raw,
      promptVersion: result.promptVersion,
      model: deps.modelUsed?.(),
    },
  };
}

// ---------- applications ----------

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/);
const ApplicationFields = z.object({
  company: z.string().trim().min(1),
  position: z.string().trim(), // optional: save a posting before choosing a role
  programType: z.enum(PROGRAM_TYPES),
  applyClose: isoDate.nullable(),
  appliedDate: isoDate.nullable(),
  applyChannel: z.enum(APPLY_CHANNELS),
  status: z.enum(STATUSES),
  postingUrl: z.string().trim(),
  notes: z.string(),
  contacts: z.string().trim(),
  interviewAt: isoDateTime.nullable(),
});

const CreateBody = z.object({
  application: ApplicationFields,
  extraction: PostingExtractionSchema,
  sourceType: z.enum(["text", "url", "image"]),
  sourceText: z.string(),
  raw: z.string(),
  promptVersion: z.string(),
  /** model that produced the extraction (from /api/extract); falls back to the configured one */
  model: z.string().optional(),
  confirmDuplicate: z.boolean().optional(),
});

export async function handleCreate(body: unknown, deps: { api: SheetsApi; model: string; calendar?: CalendarDeps }): Promise<HandlerResult> {
  const parsed = CreateBody.safeParse(body);
  if (!parsed.success) return { status: 400, body: { error: "bad_request", message: "ข้อมูลในฟอร์มไม่ครบหรือไม่ถูกต้อง", issues: parsed.error.issues.map((i) => i.path.join(".")) } };
  const { application, extraction, confirmDuplicate } = parsed.data;

  if (application.postingUrl && !confirmDuplicate) {
    const existing = await findByUrl(deps.api, application.postingUrl);
    if (existing) return { status: 409, body: { error: "duplicate", existing } };
  }

  const saved = await appendApplication(deps.api, application);
  await saveDetails(deps.api, saved.id, extraction);
  await logExtraction(deps.api, {
    id: saved.id,
    sourceType: parsed.data.sourceType,
    sourceText: parsed.data.sourceText,
    aiJson: parsed.data.raw,
    finalJson: JSON.stringify(application),
    model: parsed.data.model ?? deps.model,
    promptVersion: parsed.data.promptVersion,
  });
  const cal = await calendarStep(deps.calendar, (c) => reconcileCalendar(deps.api, c.api, [saved], c.appUrl, [saved.id]));
  return { status: 201, body: { ...saved, ...cal } };
}

export async function handleList(deps: { api: SheetsApi }): Promise<HandlerResult> {
  return { status: 200, body: await listApplications(deps.api) };
}

export async function handleGet(id: string, deps: { api: SheetsApi }): Promise<HandlerResult> {
  const application = await getApplication(deps.api, id);
  if (!application) return { status: 404, body: { error: "not_found" } };
  return { status: 200, body: { application, details: await getDetails(deps.api, id) } };
}

export async function handleDelete(id: string, deps: { api: SheetsApi; calendar?: CalendarDeps }): Promise<HandlerResult> {
  try {
    await deleteApplication(deps.api, id);
    const cal = await calendarStep(deps.calendar, (c) => reconcileCalendar(deps.api, c.api, [], c.appUrl, [id]));
    return { status: 200, body: { deleted: id, ...cal } };
  } catch (e) {
    if (e instanceof Error && /not found/.test(e.message)) return { status: 404, body: { error: "not_found" } };
    throw e;
  }
}

/** Sheet fields to change, plus optional edited details (saved to _details; the latest row wins). */
const PatchBody = ApplicationFields.partial().extend({ details: PostingExtractionSchema.optional() }).strip();

export async function handlePatch(id: string, body: unknown, deps: { api: SheetsApi; calendar?: CalendarDeps }): Promise<HandlerResult> {
  const parsed = PatchBody.safeParse(body);
  if (!parsed.success) return { status: 400, body: { error: "bad_request", issues: parsed.error.issues.map((i) => i.path.join(".")) } };
  const { details, ...fields } = parsed.data;
  try {
    const updated = await updateApplication(deps.api, id, fields);
    if (details) await saveDetails(deps.api, id, details);
    const cal = await calendarStep(deps.calendar, (c) => reconcileCalendar(deps.api, c.api, [updated], c.appUrl, [id]));
    return { status: 200, body: { ...updated, ...cal } };
  } catch (e) {
    if (e instanceof Error && /not found/.test(e.message)) return { status: 404, body: { error: "not_found" } };
    throw e;
  }
}
