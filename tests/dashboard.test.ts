import { describe, expect, it } from "vitest";
import { filterApplications, selectUrgent, summarize } from "@/lib/dashboard";
import type { Application } from "@/lib/types";

const base: Application = {
  id: "x",
  rowNumber: 2,
  company: "A",
  position: "Intern",
  programType: "Summer",
  applyClose: null,
  appliedDate: null,
  applyChannel: "เว็บบริษัท",
  status: "ยังไม่สมัคร",
  postingUrl: "",
  notes: "",
  contacts: "",
  interviewAt: null,
};
const app = (o: Partial<Application>): Application => ({ ...base, ...o });
const today = "2026-11-28";

describe("selectUrgent", () => {
  it("excludes applied, past, and no-deadline rows", () => {
    const apps = [
      app({ id: "applied", status: "Applied", applyClose: "2026-11-30" }),
      app({ id: "past", applyClose: "2026-11-27" }),
      app({ id: "none", applyClose: null }),
      app({ id: "ok", applyClose: "2026-12-01" }),
    ];
    expect(selectUrgent(apps, today).map((u) => u.app.id)).toEqual(["ok"]);
  });

  it("sorts by days left and assigns levels", () => {
    const apps = [
      app({ id: "ten", applyClose: "2026-12-08" }),
      app({ id: "two", applyClose: "2026-11-30" }),
      app({ id: "six", applyClose: "2026-12-04" }),
    ];
    expect(selectUrgent(apps, today).map((u) => [u.app.id, u.daysLeft, u.level])).toEqual([
      ["two", 2, "red"],
      ["six", 6, "orange"],
      ["ten", 10, "normal"],
    ]);
  });

  it("includes a deadline of today with 0 days left", () => {
    expect(selectUrgent([app({ applyClose: today })], today)[0].daysLeft).toBe(0);
  });
});

describe("filterApplications", () => {
  const apps = [app({ id: "1", status: "Applied", programType: "Both" }), app({ id: "2", programType: "Co-op" })];
  it("filters by status", () => expect(filterApplications(apps, "Applied", "all").map((a) => a.id)).toEqual(["1"]));
  it("filters by program type", () => expect(filterApplications(apps, "all", "Co-op").map((a) => a.id)).toEqual(["2"]));
  it("returns all with no filter", () => expect(filterApplications(apps, "all", "all")).toHaveLength(2));
});

describe("summarize", () => {
  it("counts total, waiting (Applied + Pre-Screening + No Response) and interviews", () => {
    const apps = [
      app({ status: "Applied" }),
      app({ status: "Pre-Screening" }),
      app({ status: "No Response" }),
      app({ status: "Interviewed" }),
      app({ status: "ยังไม่สมัคร" }),
    ];
    expect(summarize(apps)).toEqual({ total: 5, waiting: 3, interviews: 1 });
  });
});
