// Shared vocabulary: the exact values used in the Google Sheet dropdowns.
// Keep these identical to the Sheet, or writes to strict dropdowns will be rejected.

export const STATUSES = [
  "ยังไม่สมัคร",
  "Applied",
  "Pre-Screening",
  "Interviewed",
  "Offered",
  "Rejected / Cancelled",
  "No Response",
] as const;
export type Status = (typeof STATUSES)[number];

export const APPLY_CHANNELS = ["เว็บบริษัท", "Email", "JobsDB", "LinkedIn", "LINE", "Google Form", "อื่น ๆ"] as const;
export type ApplyChannel = (typeof APPLY_CHANNELS)[number];

// "ไม่ระบุ" is back (user decision 2026-11-28): used when the posting doesn't say; the form still highlights it.
export const PROGRAM_TYPES = ["Summer", "Co-op", "Both", "ไม่ระบุ"] as const;
export type ProgramType = (typeof PROGRAM_TYPES)[number];

/** One item in the dashboard's "อัปเดตใหม่" card (from Gmail sync). status null = needs review. */
export type UpdateItem = {
  id: string;
  company: string;
  status: Status | null;
  /** the one application this email is about; null when it matched several (pick on the edit page instead) */
  appId: string | null;
  meta: string;
  gmailUrl: string;
};

/** One row of the main sheet, as the app sees it. Dates are YYYY-MM-DD strings. */
export type Application = {
  id: string;
  rowNumber: number;
  company: string;
  position: string;
  programType: string;
  applyClose: string | null;
  appliedDate: string | null;
  applyChannel: string;
  status: Status | "";
  postingUrl: string;
  notes: string;
  contacts: string;
  interviewAt: string | null;
};
