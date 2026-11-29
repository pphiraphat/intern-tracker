// POST /api/calendar/sync — called by the Apps Script in the Sheet whenever the Sheet is edited,
// so the calendar follows direct Sheet edits within seconds (not only when the dashboard opens).
// The script cannot sign in with Google like a person, so it proves itself with a shared secret
// (SYNC_SECRET, sent in the x-sync-secret header) instead of the login cookie.
import { createHash, timingSafeEqual } from "node:crypto";
import type { CalendarApi } from "../calendar/api";
import { reconcileCalendar } from "../calendar/reconcile";
import type { SheetsApi } from "../sheets/api";
import { listApplications } from "../sheets/applications";
import type { HandlerResult } from "./handlers";

/** A secret shorter than this is treated as not configured (too easy to guess). */
export const MIN_SECRET_LENGTH = 24;

/** Constant-time comparison (hashing first makes both sides the same length). */
export function secretMatches(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!expected || expected.length < MIN_SECRET_LENGTH || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function handleCalendarSync(
  givenSecret: string | null,
  deps: { secret: string | undefined; sheets: SheetsApi; calendar: { api: CalendarApi; appUrl: string | null } | null },
): Promise<HandlerResult> {
  if (!secretMatches(givenSecret, deps.secret)) return { status: 401, body: { error: "unauthorized" } };
  if (!deps.calendar) return { status: 503, body: { error: "calendar_not_configured", message: "GOOGLE_CALENDAR_ID is not set" } };
  const apps = await listApplications(deps.sheets);
  const r = await reconcileCalendar(deps.sheets, deps.calendar.api, apps, deps.calendar.appUrl);
  return { status: 200, body: { checked: apps.length, ...r } };
}
