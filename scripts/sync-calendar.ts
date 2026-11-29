// Brings Google Calendar in line with every row in the Sheet (safe to re-run: events are updated, not duplicated).
// The dashboard does the same check in the background each time it opens; this is the manual version.
// Usage: npm run sync:calendar   (reads .env.local; APP_URL optional, e.g. https://<app>.vercel.app)
import { GoogleCalendarApi } from "../src/lib/calendar/api";
import { reconcileCalendar } from "../src/lib/calendar/reconcile";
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
const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "") || null; // must match the site's (see appBaseUrl)

async function main() {
  const sheets = GoogleSheetsApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, env.SPREADSHEET_ID);
  const cal = GoogleCalendarApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, calendarId!);
  const apps = await listApplications(sheets);
  const r = await reconcileCalendar(sheets, cal, apps, appUrl);
  console.log(`Checked ${apps.length} application(s): ${r.updated} event(s) updated, ${r.removed} removed, ${r.failed} failed.`);
  if (r.failed) process.exit(1);
}

main().catch((e) => {
  console.error("Sync failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
