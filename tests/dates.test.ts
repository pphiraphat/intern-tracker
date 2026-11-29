import { describe, expect, it } from "vitest";
import { daysBetween, formatThaiDate, greetingFor, normalizeIsoDate, serialToIso } from "@/lib/dates";

describe("formatThaiDate", () => {
  it("formats with Thai short month and CE year", () => expect(formatThaiDate("2026-11-30")).toBe("30 พ.ย. 2026"));
  it("can omit the year", () => expect(formatThaiDate("2026-12-04", { year: false })).toBe("4 ธ.ค."));
});

describe("greetingFor", () => {
  it("morning before noon", () => expect(greetingFor(9)).toBe("สวัสดีตอนเช้า"));
  it("afternoon until 17:59", () => expect(greetingFor(14)).toBe("สวัสดีตอนบ่าย"));
  it("evening from 18:00", () => expect(greetingFor(20)).toBe("สวัสดีตอนเย็น"));
});

describe("normalizeIsoDate", () => {
  it("keeps valid CE date", () => expect(normalizeIsoDate("2026-01-15")).toBe("2026-01-15"));
  it("converts Buddhist-era year", () => expect(normalizeIsoDate("2569-01-15")).toBe("2026-01-15"));
  it("rejects other formats", () => expect(normalizeIsoDate("15/01/2026")).toBeNull());
  it("rejects impossible date", () => expect(normalizeIsoDate("2026-02-30")).toBeNull());
  it("passes null through", () => expect(normalizeIsoDate(null)).toBeNull());
});

describe("serialToIso", () => {
  it("converts Sheets serial number", () => expect(serialToIso(46037)).toBe("2026-01-15"));
});

describe("daysBetween", () => {
  it("counts whole days", () => expect(daysBetween("2026-01-12", "2026-01-15")).toBe(3));
  it("is zero for same day", () => expect(daysBetween("2026-01-15", "2026-01-15")).toBe(0));
});
