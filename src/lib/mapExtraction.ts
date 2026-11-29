// AI extraction → the sheet fields shown in the review form (before the user edits and saves).
import { normalizeApplyChannel } from "./applyChannel";
import { suggestContacts } from "./contacts";
import type { PostingExtraction } from "./schema";
import type { Application } from "./types";

export type NewApplication = Omit<Application, "id" | "rowNumber">;

/** Models sometimes fill a required-looking field with a placeholder word; treat those as "not stated". */
const PLACEHOLDER = /^(unknown|n\/?a|none|null|not specified|ไม่ระบุ|ไม่ทราบ|-)$/i;
const cleanName = (s: string | null) => (s && !PLACEHOLDER.test(s.trim()) ? s.trim() : "");

export function mapExtractionToApplication(e: PostingExtraction, postingUrl: string | null): NewApplication {
  return {
    company: cleanName(e.company),
    position: cleanName(e.position),
    programType: e.programType === "Unknown" ? "ไม่ระบุ" : e.programType,
    applyClose: e.applyClose,
    appliedDate: null,
    applyChannel: normalizeApplyChannel(e.applyChannel, postingUrl),
    status: "ยังไม่สมัคร",
    postingUrl: postingUrl ?? "",
    notes: e.notes ?? "",
    contacts: suggestContacts(e.applyEmail, postingUrl),
    interviewAt: null,
  };
}
