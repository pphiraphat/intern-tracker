// Brings the calendar in line with one application (create, update or delete its two events).
import type { Application } from "../types";
import type { CalendarApi } from "./api";
import { eventIds, plannedEvents } from "./events";

export async function syncCalendar(cal: CalendarApi, app: Application, appUrl: string | null): Promise<void> {
  for (const { id, event } of plannedEvents(app, appUrl)) {
    if (event) await cal.upsert(id, event);
    else await cal.remove(id);
  }
}

export async function removeCalendarEvents(cal: CalendarApi, applicationId: string): Promise<void> {
  const ids = eventIds(applicationId);
  await cal.remove(ids.deadline);
  await cal.remove(ids.interview);
}
