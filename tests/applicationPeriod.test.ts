import { describe, expect, it } from "vitest";
import { inferApplicationWindow } from "@/lib/extract/applicationPeriod";

const SCG = `Co-operative Education Program
1. Application Period
Batch 1: November - December
Batch 2: July
2. Interview
Batch 1: February
Batch 2: August
4. Internship Period
Batch 1: May onwards`;

describe("inferApplicationWindow", () => {
  it("SCG: picks the next upcoming closing month among the batches", () => {
    expect(inferApplicationWindow(SCG, "2026-11-29")).toEqual({ open: "2026-11-01", close: "2026-12-31" });
  });

  it("after Batch 1 closed, Batch 2 (a single month) is next", () => {
    expect(inferApplicationWindow(SCG, "2027-01-05")).toEqual({ open: "2027-07-01", close: "2027-07-31" });
  });

  it("Thai month names and labels", () => {
    expect(inferApplicationWindow("ระยะเวลารับสมัคร: พฤศจิกายน - ธันวาคม", "2026-11-29")).toEqual({ open: "2026-11-01", close: "2026-12-31" });
    expect(inferApplicationWindow("เปิดรับสมัคร ม.ค. – มี.ค.", "2026-11-29")).toEqual({ open: "2027-01-01", close: "2027-03-31" });
  });

  it("English abbreviations and en dash", () => {
    expect(inferApplicationWindow("Application period: Nov–Dec", "2026-11-29")).toEqual({ open: "2026-11-01", close: "2026-12-31" });
  });

  it("a range across the new year opens in the previous year", () => {
    expect(inferApplicationWindow("Application Period: November - February", "2026-11-29")).toEqual({ open: "2026-11-01", close: "2027-02-28" });
  });

  it("uses the real last day of the month (leap years too)", () => {
    expect(inferApplicationWindow("Application Period: January - February", "2027-03-01")).toEqual({ open: "2028-01-01", close: "2028-02-29" });
  });

  it("a 'รับสมัคร…ฝึกงาน' heading is not an application period (those months are the internship)", () => {
    expect(inferApplicationWindow("รับสมัครนักศึกษาฝึกงาน ช่วง มิ.ย. - ส.ค. 2570", "2026-11-29")).toBeNull();
    expect(inferApplicationWindow("We are hiring interns: June - August", "2026-11-29")).toBeNull();
  });

  it("a year written next to the months is used as is (an old posting stays in the past)", () => {
    expect(inferApplicationWindow("Application Period: November - December 2025", "2026-11-29")).toEqual({ open: "2025-11-01", close: "2025-12-31" });
    expect(inferApplicationWindow("ระยะเวลารับสมัคร: พฤศจิกายน - ธันวาคม 2570", "2026-11-29")).toEqual({ open: "2027-11-01", close: "2027-12-31" });
  });

  it("only reads the application period — never the internship or interview months", () => {
    expect(inferApplicationWindow("Internship Period: May - August\nInterview: February", "2026-11-29")).toBeNull();
    expect(inferApplicationWindow("No dates here", "2026-11-29")).toBeNull();
  });
});
