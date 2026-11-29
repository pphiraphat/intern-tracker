// Google Calendar access through the same service account as Sheets.
// The user shares one calendar ("InternTracker") with the service account — no extra login, nothing expires.
import { google } from "googleapis";
import type { CalendarEvent } from "./events";

export interface CalendarApi {
  /** Create the event with this id, or replace it if it exists (also restores a deleted one). */
  upsert(id: string, event: CalendarEvent): Promise<void>;
  /** Delete the event; no error if it does not exist. */
  remove(id: string): Promise<void>;
}

type EventsClient = {
  events: {
    update: (req: { calendarId: string; eventId: string; requestBody: unknown }) => Promise<unknown>;
    insert: (req: { calendarId: string; requestBody: unknown }) => Promise<unknown>;
    delete: (req: { calendarId: string; eventId: string }) => Promise<unknown>;
  };
};

const httpCode = (e: unknown) => Number((e as { code?: unknown; status?: unknown })?.code ?? (e as { status?: unknown })?.status);

export class GoogleCalendarApi implements CalendarApi {
  constructor(private client: EventsClient, private calendarId: string) {}

  static fromServiceAccount(email: string, privateKey: string, calendarId: string): GoogleCalendarApi {
    const auth = new google.auth.JWT({ email, key: privateKey, scopes: ["https://www.googleapis.com/auth/calendar.events"] });
    return new GoogleCalendarApi(google.calendar({ version: "v3", auth }) as unknown as EventsClient, calendarId);
  }

  async upsert(id: string, event: CalendarEvent): Promise<void> {
    try {
      await this.client.events.update({ calendarId: this.calendarId, eventId: id, requestBody: event });
    } catch (e) {
      if (httpCode(e) !== 404) throw e;
      await this.client.events.insert({ calendarId: this.calendarId, requestBody: { id, ...event } });
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.client.events.delete({ calendarId: this.calendarId, eventId: id });
    } catch (e) {
      const code = httpCode(e);
      if (code !== 404 && code !== 410) throw e; // 410 = already deleted
    }
  }
}
