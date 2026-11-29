// POST /api/calendar/sync — webhook for the Apps Script in the Sheet (docs/setup/06-apps-script.md).
// No login cookie here: the request must carry SYNC_SECRET in the x-sync-secret header.
import { handleCalendarSync } from "@/lib/api/calendarSync";
import { getCalendar, getSheetsApi } from "@/lib/server";

// a full check touches every changed event; give it room on Vercel
export const maxDuration = 60;

export async function POST(request: Request) {
  const r = await handleCalendarSync(request.headers.get("x-sync-secret"), {
    secret: process.env.SYNC_SECRET,
    sheets: getSheetsApi(),
    calendar: getCalendar(),
  });
  return Response.json(r.body, { status: r.status });
}
