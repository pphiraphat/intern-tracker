import { describe, expect, it } from "vitest";
import { GoogleCalendarApi, type CalendarApi } from "@/lib/calendar/api";
import { eventIds, type CalendarEvent } from "@/lib/calendar/events";
import { removeCalendarEvents, syncCalendar } from "@/lib/calendar/sync";
import type { Application } from "@/lib/types";

class FakeCalendar implements CalendarApi {
  events = new Map<string, CalendarEvent>();
  async upsert(id: string, event: CalendarEvent) {
    this.events.set(id, event);
  }
  async remove(id: string) {
    this.events.delete(id);
  }
}

const app: Application = {
  id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", rowNumber: 2, company: "SCG", position: "", programType: "Co-op",
  applyClose: "2026-12-31", appliedDate: null, applyChannel: "", status: "ยังไม่สมัคร", postingUrl: "", notes: "", contacts: "", interviewAt: null,
};
const ids = eventIds(app.id);

describe("syncCalendar", () => {
  it("creates the deadline event, then removes it once applied, and adds the interview", async () => {
    const cal = new FakeCalendar();
    await syncCalendar(cal, app, null);
    expect([...cal.events.keys()]).toEqual([ids.deadline]);

    await syncCalendar(cal, { ...app, status: "Interviewed", interviewAt: "2027-01-10T10:00" }, null);
    expect([...cal.events.keys()]).toEqual([ids.interview]);
  });

  it("removeCalendarEvents deletes both events", async () => {
    const cal = new FakeCalendar();
    await syncCalendar(cal, { ...app, interviewAt: "2027-01-10" }, null);
    expect(cal.events.size).toBe(2);
    await removeCalendarEvents(cal, app.id);
    expect(cal.events.size).toBe(0);
  });
});

describe("GoogleCalendarApi", () => {
  const httpError = (code: number) => Object.assign(new Error(`HTTP ${code}`), { code });
  const event = { summary: "x" } as unknown as CalendarEvent;

  it("updates an existing event; inserts it (with our id) when it does not exist yet", async () => {
    const calls: string[] = [];
    let inserted: unknown;
    const client = {
      events: {
        update: async () => {
          calls.push("update");
          throw httpError(404);
        },
        insert: async (req: { requestBody: unknown }) => {
          calls.push("insert");
          inserted = req.requestBody;
        },
        delete: async () => {},
      },
    };
    await new GoogleCalendarApi(client, "cal@group").upsert("itcabc", event);
    expect(calls).toEqual(["update", "insert"]);
    expect(inserted).toMatchObject({ id: "itcabc", summary: "x" });
  });

  it("deleting an event that is already gone is fine; other errors are not swallowed", async () => {
    const gone = { events: { update: async () => {}, insert: async () => {}, delete: async () => { throw httpError(410); } } };
    await expect(new GoogleCalendarApi(gone, "c").remove("x")).resolves.toBeUndefined();
    const denied = { events: { update: async () => {}, insert: async () => {}, delete: async () => { throw httpError(403); } } };
    await expect(new GoogleCalendarApi(denied, "c").remove("x")).rejects.toThrow("403");
  });
});
