import { describe, expect, it } from "vitest";
import { eventIds, plannedEvents } from "@/lib/calendar/events";
import type { Application } from "@/lib/types";

const base: Application = {
  id: "129f6686-bd81-43c8-9040-5e4700670000", rowNumber: 2, company: "SCG", position: "Data Analyst", programType: "Co-op",
  applyClose: "2026-12-31", appliedDate: null, applyChannel: "LINE", status: "ยังไม่สมัคร",
  postingUrl: "https://career.scg.com/x", notes: "", contacts: "", interviewAt: null,
};
const APP = "https://intern-tracker.example";

describe("eventIds", () => {
  it("are stable, Calendar-safe ids (a–v, 0–9) derived from the application id", () => {
    const ids = eventIds(base.id);
    expect(ids.deadline).toBe("itc129f6686bd8143c890405e4700670000");
    expect(ids.interview).toBe("its129f6686bd8143c890405e4700670000");
    for (const id of Object.values(ids)) expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
  });
});

describe("plannedEvents", () => {
  it("not applied + deadline → all-day deadline event with reminders; no interview event", () => {
    const [deadline, interview] = plannedEvents(base, APP);
    expect(deadline.id).toBe(eventIds(base.id).deadline);
    expect(deadline.event).toMatchObject({
      summary: "ปิดรับ: SCG · Data Analyst",
      start: { date: "2026-12-31" },
      end: { date: "2027-01-01" },
      status: "confirmed",
    });
    expect(deadline.event?.description).toContain("https://career.scg.com/x");
    expect(deadline.event?.description).toContain(`${APP}/applications/${base.id}`);
    expect(deadline.event?.reminders?.useDefault).toBe(false);
    expect(interview).toEqual({ id: eventIds(base.id).interview, event: null });
  });

  it("no position → summary has just the company", () => {
    expect(plannedEvents({ ...base, position: "" }, APP)[0].event?.summary).toBe("ปิดรับ: SCG");
  });

  it("already applied or no deadline → the deadline event is removed", () => {
    expect(plannedEvents({ ...base, status: "Applied" }, APP)[0].event).toBeNull();
    expect(plannedEvents({ ...base, applyClose: null }, APP)[0].event).toBeNull();
  });

  it("interview with a time → 1-hour event in Bangkok time", () => {
    const interview = plannedEvents({ ...base, status: "Interviewed", interviewAt: "2027-01-10T13:30" }, APP)[1];
    expect(interview.event).toMatchObject({
      summary: "สัมภาษณ์: SCG · Data Analyst",
      start: { dateTime: "2027-01-10T13:30:00", timeZone: "Asia/Bangkok" },
      end: { dateTime: "2027-01-10T14:30:00", timeZone: "Asia/Bangkok" },
    });
  });

  it("interview with only a date → all-day event", () => {
    const interview = plannedEvents({ ...base, interviewAt: "2027-01-10" }, APP)[1];
    expect(interview.event).toMatchObject({ start: { date: "2027-01-10" }, end: { date: "2027-01-11" } });
  });

  it("an interview late in the evening still ends on the right day", () => {
    const interview = plannedEvents({ ...base, interviewAt: "2027-01-10T23:30" }, APP)[1];
    expect(interview.event?.end).toEqual({ dateTime: "2027-01-11T00:30:00", timeZone: "Asia/Bangkok" });
  });

  it("works without an app URL", () => {
    expect(plannedEvents(base, null)[0].event?.description).not.toContain("undefined");
  });
});
