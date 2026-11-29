// POST /api/extract — { kind: "text", text } | { kind: "url", url } | { kind: "image", mimeType, data }
// → AI-extracted fields for the review form.
// Login required: each handler returns 401 when not signed in as the allowed account.
import { unauthorized } from "@/auth";
import { handleExtract } from "@/lib/api/handlers";
import { todayIso } from "@/lib/dates";
import { extractPosting } from "@/lib/extract/extractPosting";
import { fetchPageText } from "@/lib/fetchPage";
import { getGemini } from "@/lib/server";

// Gemini can take up to 30s per try, plus one retry and the fallback model: give the function room on Vercel.
export const maxDuration = 60;

export async function POST(request: Request) {
  const denied = await unauthorized();
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const gemini = getGemini();
  const r = await handleExtract(body, {
    fetchPage: (url) => fetchPageText(url),
    extract: (text, page, image) => extractPosting(text, gemini.generate, todayIso(), page, image),
    modelUsed: gemini.modelUsed,
  });
  return Response.json(r.body, { status: r.status });
}
