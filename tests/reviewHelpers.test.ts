import { describe, expect, it } from "vitest";
import { applyDetailEdits, baseDetails, fieldsToHighlight } from "@/components/reviewHelpers";

describe("baseDetails", () => {
  it("builds an empty details object for a row typed by hand (no AI extraction saved)", () => {
    const d = baseDetails({ id: "1", rowNumber: 2, company: "A", position: "B", programType: "Co-op", applyClose: "2026-12-31", appliedDate: null, applyChannel: "LINE", status: "Applied", postingUrl: "", notes: "", contacts: "", interviewAt: null });
    expect(d).toMatchObject({ company: "A", position: "B", programType: "Co-op", applyClose: "2026-12-31", qualifications: [], requiredDocuments: [], duration: null, uncertainFields: [] });
  });
  it("maps a program type outside the AI enum to Unknown", () => {
    expect(baseDetails({ id: "1", rowNumber: 2, company: "", position: "", programType: "ไม่ระบุ", applyClose: null, appliedDate: null, applyChannel: "", status: "", postingUrl: "", notes: "", contacts: "", interviewAt: null }).programType).toBe("Unknown");
  });
});

describe("applyDetailEdits", () => {
  it("replaces detail fields with the user's edits (lists split by line / comma, blanks → null / [])", () => {
    const out = applyDetailEdits(validPosting, {
      qualifications: "ปี 3–4\n  GPA 2.70+  \n\n",
      duration: "",
      period: "Batch 1: May onwards",
      location: " Bangkok ",
      compensation: "500 บาท/วัน",
      requiredDocuments: "CV,  Transcript ,",
    });
    expect(out).toMatchObject({
      qualifications: ["ปี 3–4", "GPA 2.70+"],
      duration: null,
      period: "Batch 1: May onwards",
      location: "Bangkok",
      compensation: "500 บาท/วัน",
      requiredDocuments: ["CV", "Transcript"],
    });
    expect(out.company).toBe(validPosting.company); // untouched fields kept
    expect(out.uncertainFields).toEqual(validPosting.uncertainFields);
  });
});
import { validPosting } from "./fixtures";

describe("fieldsToHighlight", () => {
  it("includes uncertain fields and null fields", () => {
    const set = fieldsToHighlight({ ...validPosting, uncertainFields: ["applyClose"], compensation: null });
    expect(set.has("applyClose")).toBe(true);
    expect(set.has("compensation")).toBe(true);
  });
  it("flags a missing company", () => {
    expect(fieldsToHighlight({ ...validPosting, company: null, uncertainFields: [] }).has("company")).toBe(true);
  });
  it("includes empty arrays", () => {
    expect(fieldsToHighlight({ ...validPosting, requiredDocuments: [], uncertainFields: [] }).has("requiredDocuments")).toBe(true);
  });
  it("does not flag filled fields or applyEmail", () => {
    const set = fieldsToHighlight({ ...validPosting, uncertainFields: [], applyEmail: null });
    expect(set.has("company")).toBe(false);
    expect(set.has("applyEmail")).toBe(false);
  });
});
