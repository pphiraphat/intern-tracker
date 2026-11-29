import { describe, expect, it } from "vitest";
import { handleCalendarSync, secretMatches } from "@/lib/api/calendarSync";
import type { CalendarApi } from "@/lib/calendar/api";
import { ADDED_HEADERS, ORIGINAL_HEADERS, SHEET_NAME } from "@/lib/sheets/columns";
import { FakeSheets } from "./fakeSheets";

const SECRET = "s3cret-value-that-is-long-enough";
const cal = (): CalendarApi & { ids: string[] } => {
  const ids: string[] = [];
  return { ids, upsert: async (id) => void ids.push(id), remove: async () => {} };
};
const sheetWithRow = () => {
  const headers = [...ORIGINAL_HEADERS, ...ADDED_HEADERS];
  const row = headers.map((h) => (h === "บริษัท" ? "SCG" : h === "วันปิดรับสมัคร" ? "2026-12-31" : h === "สถานะ" ? "ยังไม่สมัคร" : h === "id" ? "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" : ""));
  return new FakeSheets({ [SHEET_NAME]: [headers, row] });
};

describe("secretMatches", () => {
  it("matches only the exact secret", () => {
    expect(secretMatches(SECRET, SECRET)).toBe(true);
    expect(secretMatches("wrong", SECRET)).toBe(false);
    expect(secretMatches(null, SECRET)).toBe(false);
  });
  it("never matches when no secret is configured (or it is too short to be safe)", () => {
    expect(secretMatches("", "")).toBe(false);
    expect(secretMatches("short", "short")).toBe(false);
  });
});

describe("handleCalendarSync", () => {
  it("wrong or missing secret → 401, nothing touched", async () => {
    const c = cal();
    const r = await handleCalendarSync("nope", { secret: SECRET, sheets: sheetWithRow(), calendar: { api: c, appUrl: null } });
    expect(r.status).toBe(401);
    expect(c.ids).toEqual([]);
  });

  it("calendar not configured → 503", async () => {
    const r = await handleCalendarSync(SECRET, { secret: SECRET, sheets: sheetWithRow(), calendar: null });
    expect(r.status).toBe(503);
  });

  it("right secret → reconciles the Sheet into the calendar", async () => {
    const c = cal();
    const r = await handleCalendarSync(SECRET, { secret: SECRET, sheets: sheetWithRow(), calendar: { api: c, appUrl: null } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ checked: 1, updated: 1, removed: 0, failed: 0 });
    expect(c.ids).toHaveLength(1);
  });
});
