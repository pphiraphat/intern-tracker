import { describe, expect, it } from "vitest";
import { decideUpdate, type EmailClassification } from "@/lib/gmail/decide";
import type { Status } from "@/lib/types";

const c = (over: Partial<EmailClassification>): EmailClassification => ({ category: "other", confident: true, interviewAt: null, reason: "r", ...over });
const d = (status: Status | "", cls: Partial<EmailClassification>, opts: { ambiguous?: boolean; appliedDate?: string | null } = {}) =>
  decideUpdate({ status, appliedDate: opts.appliedDate ?? null, interviewAt: null }, c(cls), { ambiguous: !!opts.ambiguous, emailDate: "2026-11-29" });

describe("decideUpdate (spec §8.2)", () => {
  it("not about an application → skip", () => {
    expect(d("Applied", { category: "unrelated" })).toEqual({ action: "skip" });
  });

  it("confirmation from ยังไม่สมัคร → Applied, and fills the applied date", () => {
    expect(d("ยังไม่สมัคร", { category: "acknowledged" })).toEqual({ action: "update", status: "Applied", appliedDate: "2026-11-29" });
    expect(d("ยังไม่สมัคร", { category: "acknowledged" }, { appliedDate: "2026-11-01" })).toEqual({ action: "update", status: "Applied" });
  });

  it("moves forward only: assessment, interview, offer", () => {
    expect(d("Applied", { category: "assessment" })).toMatchObject({ action: "update", status: "Pre-Screening" });
    expect(d("Pre-Screening", { category: "interview", interviewAt: "2027-01-10T13:30" })).toEqual({ action: "update", status: "Interviewed", interviewAt: "2027-01-10T13:30" });
    expect(d("Interviewed", { category: "offer" })).toMatchObject({ action: "update", status: "Offered" });
  });

  it("No Response counts as Applied's step and can move on", () => {
    expect(d("No Response", { category: "interview" })).toMatchObject({ action: "update", status: "Interviewed" });
    expect(d("No Response", { category: "acknowledged" })).toEqual({ action: "skip" });
  });

  it("never moves backwards", () => {
    expect(d("Interviewed", { category: "acknowledged" })).toEqual({ action: "skip" });
    expect(d("Offered", { category: "assessment" })).toEqual({ action: "skip" });
  });

  it("rejection works from any step", () => {
    expect(d("Offered", { category: "rejected" })).toMatchObject({ action: "update", status: "Rejected / Cancelled" });
    expect(d("ยังไม่สมัคร", { category: "rejected" })).toMatchObject({ action: "update", status: "Rejected / Cancelled" });
  });

  it("already Rejected / Cancelled → never touched, shown for review", () => {
    expect(d("Rejected / Cancelled", { category: "interview" })).toMatchObject({ action: "review" });
  });

  it("not confident, 'other', or several matching rows → review, no change", () => {
    expect(d("Applied", { category: "interview", confident: false })).toMatchObject({ action: "review" });
    expect(d("Applied", { category: "other" })).toMatchObject({ action: "review" });
    expect(d("Applied", { category: "offer" }, { ambiguous: true })).toMatchObject({ action: "review" });
  });

  it("interview with no clear date → status moves, flagged so the user checks the date", () => {
    expect(d("Applied", { category: "interview", interviewAt: null })).toEqual({ action: "update", status: "Interviewed", needsReview: true });
  });

  it("another interview email while already Interviewed → only the new date is set", () => {
    expect(d("Interviewed", { category: "interview", interviewAt: "2027-02-01T09:00" })).toEqual({ action: "update", interviewAt: "2027-02-01T09:00" });
    expect(d("Interviewed", { category: "interview", interviewAt: null })).toEqual({ action: "skip" });
  });
});
