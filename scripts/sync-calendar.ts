// Brings Google Calendar in line with every row in the Sheet (safe to re-run: events are updated, not duplicated).
// Use it once after setting up the calendar, or after editing dates directly in the Sheet.
// Usage: npm run sync:calendar   (reads .env.local; APP_URL optional, e.g. https://<app>.vercel.app)
import { GoogleCalendarApi } from "../src/lib/calendar/api";
import { syncCalendar } from "../src/lib/calendar/sync";
import { pickEnv } from "../src/lib/env";
import { GoogleSheetsApi } from "../src/lib/sheets/api";
import { listApplications } from "../src/lib/sheets/applications";

process.loadEnvFile(".env.local");
const env = pickEnv(["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY", "SPREADSHEET_ID"]);
const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
if (!calendarId) {
  console.error("GOOGLE_CALENDAR_ID is not set in .env.local (see docs/setup/05-google-calendar.md)");
  process.exit(1);
}
const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "") || null;

async function main() {
  const sheets = GoogleSheetsApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, env.SPREADSHEET_ID);
  const cal = GoogleCalendarApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, calendarId!);
  const apps = await listApplications(sheets);
  for (const app of apps) {
    await syncCalendar(cal, app, appUrl);
    console.log(`✓ ${app.company || "(ไม่ระบุบริษัท)"}${app.position ? ` · ${app.position}` : ""}`);
  }
  console.log(`Synced ${apps.length} application(s).`);
}

main().catch((e) => {
  console.error("Sync failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
