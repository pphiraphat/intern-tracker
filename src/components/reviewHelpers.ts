// Decides which fields the review form highlights: anything the AI said it wasn't sure about,
// plus anything the posting didn't state (null / empty list). Apply email is optional, so never flagged.
import type { PostingExtraction } from "@/lib/schema";
import type { Application } from "@/lib/types";

const NEVER_FLAG = new Set(["applyEmail", "uncertainFields", "notes"]);

/** Empty details for a row that has no saved AI extraction (e.g. typed by hand in the Sheet). */
export function baseDetails(app: Application): PostingExtraction {
  const types = ["Summer", "Co-op", "Both"] as const;
  return {
    company: app.company || null,
    position: app.position || null,
    track: "Other",
    programType: (types as readonly string[]).includes(app.programType) ? (app.programType as (typeof types)[number]) : "Unknown",
    duration: null,
    period: null,
    applyOpen: null,
    applyClose: app.applyClose,
    qualifications: [],
    location: null,
    compensation: null,
    requiredDocuments: [],
    applyChannel: app.applyChannel || null,
    applyEmail: null,
    notes: app.notes || null,
    uncertainFields: [],
  };
}

export type DetailEdits = {
  qualifications: string;
  duration: string;
  period: string;
  location: string;
  compensation: string;
  requiredDocuments: string;
};

/** The extras the user edited in the form → back into the extraction saved to _details. */
export function applyDetailEdits(e: PostingExtraction, edits: DetailEdits): PostingExtraction {
  const text = (s: string) => s.trim() || null;
  const list = (s: string, sep: RegExp) => s.split(sep).map((x) => x.trim()).filter(Boolean);
  return {
    ...e,
    qualifications: list(edits.qualifications, /\n/),
    duration: text(edits.duration),
    period: text(edits.period),
    location: text(edits.location),
    compensation: text(edits.compensation),
    requiredDocuments: list(edits.requiredDocuments, /[,\n]/),
  };
}

export function fieldsToHighlight(e: PostingExtraction): Set<string> {
  const out = new Set(e.uncertainFields);
  for (const [key, value] of Object.entries(e)) {
    if (NEVER_FLAG.has(key)) continue;
    if (value === null || (Array.isArray(value) && value.length === 0)) out.add(key);
  }
  return out;
}
