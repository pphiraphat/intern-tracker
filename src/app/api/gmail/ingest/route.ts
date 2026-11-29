// POST /api/gmail/ingest — webhook for the Apps Script's hourly Gmail check (docs/setup/07-gmail-sync.md).
// No login cookie here: the request must carry SYNC_SECRET in the x-sync-secret header.
import { handleGmailIngest } from "@/lib/api/gmailIngest";
import { todayIso } from "@/lib/dates";
import { emailJsonSchema } from "@/lib/gmail/classify";
import { getCalendar, getGemini, getSheetsApi } from "@/lib/server";

// one Gemini call per matched email (up to 25 per request)
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const r = await handleGmailIngest(request.headers.get("x-sync-secret"), body, {
    secret: process.env.SYNC_SECRET,
    sheets: getSheetsApi(),
    generate: getGemini(emailJsonSchema).generate,
    todayIso: todayIso(),
    calendar: getCalendar(),
  });
  return Response.json(r.body, { status: r.status });
}
