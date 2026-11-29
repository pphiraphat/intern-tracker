import { describe, expect, it } from "vitest";
import type { CalendarApi } from "@/lib/calendar/api";
import { eventIds, type CalendarEvent } from "@/lib/calendar/events";
import { CALENDAR_STATE_SHEET, reconcileCalendar } from "@/lib/calendar/reconcile";
import type { Application } from "@/lib/types";
import { FakeSheets } from "./fakeSheets";

class CountingCalendar implements CalendarApi {
  events = new Map<string, CalendarEvent>();
  calls: string[] = [];
  async upsert(id: string, event: CalendarEvent) {
    this.calls.push(`upsert ${id.slice(0, 3)}`);
    this.events.set(id, event);
  }
  async remove(id: string) {
    this.calls.push(`remove ${id.slice(0, 3)}`);
    this.events.delete(id);
  }
}

const app = (over: Partial<Application> = {}): Application => ({
  id: "11111111-2222-3333-4444-555555555555", rowNumber: 2, company: "SCG", position: "", programType: "Co-op",
  applyClose: "2026-12-31", appliedDate: null, applyChannel: "", status: "ยังไม่สมัคร", postingUrl: "", notes: "", contacts: "", interviewAt: null,
  ...over,
});
const ids = eventIds(app().id);

describe("reconcileCalendar", () => {
  it("first run creates events and remembers them in a hidden tab", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app()], null);
    expect(cal.calls).toEqual(["upsert itc"]);
    expect((await sheets.listTabs()).find((t) => t.title === CALENDAR_STATE_SHEET)?.hidden).toBe(true);
  });

  it("nothing changed in the Sheet → no Calendar calls", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app()], null);
    cal.calls = [];
    await reconcileCalendar(sheets, cal, [app()], null);
    expect(cal.calls).toEqual([]);
  });

  it("a date edited directly in the Sheet → that event is updated", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app()], null);
    cal.calls = [];
    await reconcileCalendar(sheets, cal, [app({ applyClose: "2027-01-15" })], null);
    expect(cal.calls).toEqual(["upsert itc"]);
    expect(cal.events.get(ids.deadline)?.start).toEqual({ date: "2027-01-15" });
  });

  it("status changed to Applied in the Sheet → deadline event removed", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app()], null);
    cal.calls = [];
    await reconcileCalendar(sheets, cal, [app({ status: "Applied" })], null);
    expect(cal.calls).toEqual(["remove itc"]);
    cal.calls = [];
    await reconcileCalendar(sheets, cal, [app({ status: "Applied" })], null);
    expect(cal.calls).toEqual([]);
  });

  it("row deleted in the Sheet → its events are removed", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app({ interviewAt: "2027-01-10" })], null);
    expect(cal.events.size).toBe(2);
    await reconcileCalendar(sheets, cal, [], null);
    expect(cal.events.size).toBe(0);
  });

  it("scoped to one application: records its events, leaves others alone", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    const other = app({ id: "99999999-2222-3333-4444-555555555555" });
    await reconcileCalendar(sheets, cal, [app()], null, [app().id]);
    expect(cal.calls).toEqual(["upsert itc"]);
    // the other app is not in scope → untouched even though it is missing from the list
    cal.calls = [];
    await reconcileCalendar(sheets, cal, [], null, [other.id]);
    expect(cal.calls).toEqual([]);
    expect(cal.events.size).toBe(1);
  });

  it("an event made by a save is removed when the row is later deleted directly in the Sheet", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app({ interviewAt: "2027-01-10T10:00" })], null, [app().id]); // a save
    await reconcileCalendar(sheets, cal, [], null); // dashboard / Apps Script check after the row was deleted
    expect(cal.events.size).toBe(0);
  });

  it("deleting through the app (scoped, no app) removes its events and forgets them", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    await reconcileCalendar(sheets, cal, [app()], null);
    await reconcileCalendar(sheets, cal, [], null, [app().id]);
    expect(cal.events.size).toBe(0);
    cal.calls = [];
    await reconcileCalendar(sheets, cal, [], null);
    expect(cal.calls).toEqual([]);
  });

  it("rows without an id yet are skipped", async () => {
    const cal = new CountingCalendar();
    await reconcileCalendar(new FakeSheets({}), cal, [app({ id: "" })], null);
    expect(cal.calls).toEqual([]);
  });

  it("one failing event does not stop the rest, and is retried next time", async () => {
    const sheets = new FakeSheets({});
    const cal = new CountingCalendar();
    const other = app({ id: "99999999-2222-3333-4444-555555555555" });
    let failOnce = true;
    const flaky: CalendarApi = {
      upsert: async (id, e) => {
        if (failOnce && id === ids.deadline) {
          failOnce = false;
          throw new Error("boom");
        }
        await cal.upsert(id, e);
      },
      remove: (id) => cal.remove(id),
    };
    const r = await reconcileCalendar(sheets, flaky, [app(), other], null);
    expect(r.failed).toBe(1);
    expect(cal.events.has(eventIds(other.id).deadline)).toBe(true);
    cal.calls = [];
    await reconcileCalendar(sheets, flaky, [app(), other], null);
    expect(cal.calls).toEqual(["upsert itc"]);
  });
});
