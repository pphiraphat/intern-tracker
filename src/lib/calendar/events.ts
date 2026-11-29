// Which Google Calendar events an application should have. Pure (no network) so it is unit-tested.
// Event ids are derived from the application id, so the app never has to store them:
// saving again updates the same events, and deleting the application deletes them.
import type { Application } from "../types";

export const CALENDAR_TIME_ZONE = "Asia/Bangkok";

/** The parts of a Calendar event we set (a subset of calendar_v3.Schema$Event). */
export type CalendarEvent = {
  summary: string;
  description: string;
  start: { date: string } | { dateTime: string; timeZone: string };
  end: { date: string } | { dateTime: string; timeZone: string };
  status: "confirmed";
  reminders: { useDefault: false; overrides: { method: "popup"; minutes: number }[] };
};

/** event: what the event should look like, or null = it should not exist (delete if present). */
export type PlannedEvent = { id: string; event: CalendarEvent | null };

/**
 * Calendar event ids may use only a–v and 0–9 (5–1024 chars). A UUID without dashes is hex (0–9, a–f),
 * so "itc"/"its" + hex is always valid. itc = closing date, its = interview (สัมภาษณ์).
 */
export function eventIds(applicationId: string): { deadline: string; interview: string } {
  const hex = applicationId.toLowerCase().replace(/[^0-9a-f]/g, "");
  return { deadline: `itc${hex}`, interview: `its${hex}` };
}

const DAY_MIN = 24 * 60;
// all-day events start at 00:00, so "minutes before" counts back from midnight: 900 = 09:00 the day before
const AT_9AM_DAYS_BEFORE = (days: number) => days * DAY_MIN - 9 * 60;

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2027-01-10T13:30" + 60 min → "2027-01-10T14:30:00" (wall-clock time, no zone conversion). */
function addMinutes(localDateTime: string, minutes: number): string {
  const d = new Date(`${localDateTime.slice(0, 16)}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 19);
}

function title(prefix: string, app: Application): string {
  return `${prefix}: ${app.company}${app.position ? ` · ${app.position}` : ""}`;
}

function description(app: Application, appUrl: string | null): string {
  return [
    app.postingUrl ? `ประกาศ: ${app.postingUrl}` : "",
    app.applyChannel ? `ช่องทางสมัคร: ${app.applyChannel}` : "",
    appUrl ? `แก้ไขใน InternTracker: ${appUrl}/applications/${app.id}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function plannedEvents(app: Application, appUrl: string | null): [PlannedEvent, PlannedEvent] {
  const ids = eventIds(app.id);
  const notApplied = app.status === "ยังไม่สมัคร" || app.status === "";

  // Closing date: only worth a reminder while you have not applied yet.
  const deadline: CalendarEvent | null =
    app.applyClose && notApplied
      ? {
          summary: title("ปิดรับ", app),
          description: description(app, appUrl),
          start: { date: app.applyClose },
          end: { date: addDays(app.applyClose, 1) },
          status: "confirmed",
          reminders: { useDefault: false, overrides: [{ method: "popup", minutes: AT_9AM_DAYS_BEFORE(3) }, { method: "popup", minutes: AT_9AM_DAYS_BEFORE(1) }] },
        }
      : null;

  let interview: CalendarEvent | null = null;
  if (app.interviewAt) {
    const hasTime = app.interviewAt.length > 10;
    interview = {
      summary: title("สัมภาษณ์", app),
      description: description(app, appUrl),
      start: hasTime ? { dateTime: addMinutes(app.interviewAt, 0), timeZone: CALENDAR_TIME_ZONE } : { date: app.interviewAt },
      end: hasTime ? { dateTime: addMinutes(app.interviewAt, 60), timeZone: CALENDAR_TIME_ZONE } : { date: addDays(app.interviewAt, 1) },
      status: "confirmed",
      reminders: hasTime
        ? { useDefault: false, overrides: [{ method: "popup", minutes: DAY_MIN }, { method: "popup", minutes: 60 }] }
        : { useDefault: false, overrides: [{ method: "popup", minutes: AT_9AM_DAYS_BEFORE(1) }] },
    };
  }

  return [
    { id: ids.deadline, event: deadline },
    { id: ids.interview, event: interview },
  ];
}
