import { describe, expect, it } from "vitest";
import { PostingExtractionSchema } from "@/lib/schema";
import { validPosting } from "./fixtures";

describe("PostingExtractionSchema", () => {
  it("accepts a valid posting", () => {
    expect(PostingExtractionSchema.safeParse(validPosting).success).toBe(true);
  });
  it("allows company and position to be null (AI must not write 'Unknown')", () => {
    expect(PostingExtractionSchema.safeParse({ ...validPosting, company: null, position: null }).success).toBe(true);
  });
  it("rejects unknown programType", () => {
    expect(PostingExtractionSchema.safeParse({ ...validPosting, programType: "Intern" }).success).toBe(false);
  });
  it("requires applyEmail key (nullable)", () => {
    const rest: Partial<typeof validPosting> = { ...validPosting };
    delete rest.applyEmail;
    expect(PostingExtractionSchema.safeParse(rest).success).toBe(false);
  });
});
