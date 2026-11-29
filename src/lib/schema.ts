// The shape Gemini must answer with when it reads a posting.
// Every "maybe missing" field is nullable: the AI must say null instead of guessing.
import { z } from "zod";

const nullableText = z.string().nullable();

export const PostingExtractionSchema = z.object({
  // nullable so the AI can say "not stated" instead of writing "Unknown" into the sheet
  company: nullableText,
  position: nullableText,
  track: z.enum(["Software", "AI", "Data", "IoT", "Other"]),
  programType: z.enum(["Summer", "Co-op", "Both", "Unknown"]),
  duration: nullableText,
  period: nullableText,
  applyOpen: nullableText.describe("YYYY-MM-DD"),
  applyClose: nullableText.describe("YYYY-MM-DD"),
  qualifications: z.array(z.string()),
  location: nullableText,
  compensation: nullableText,
  requiredDocuments: z.array(z.string()),
  applyChannel: nullableText,
  applyEmail: nullableText,
  notes: nullableText,
  uncertainFields: z.array(z.string()),
});

export type PostingExtraction = z.infer<typeof PostingExtractionSchema>;

/** JSON Schema version, sent to Gemini so it must answer in this shape. */
export const postingJsonSchema = z.toJSONSchema(PostingExtractionSchema);
