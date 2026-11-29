// What an HR email should do to an application (spec §8.2). Pure, so every rule is unit-tested.
import type { Status } from "../types";

export const EMAIL_CATEGORIES = ["unrelated", "acknowledged", "assessment", "interview", "offer", "rejected", "other"] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

/** Gemini's reading of one email. interviewAt only when the email states the date clearly. */
export type EmailClassification = {
  category: EmailCategory;
  confident: boolean;
  interviewAt: string | null;
  reason: string;
};

export type Decision =
  | { action: "skip" }
  | { action: "review"; why: string }
  | { action: "update"; status?: Status; appliedDate?: string; interviewAt?: string; needsReview?: true };

const TARGET: Partial<Record<EmailCategory, Status>> = {
  acknowledged: "Applied",
  assessment: "Pre-Screening",
  interview: "Interviewed",
  offer: "Offered",
  rejected: "Rejected / Cancelled",
};

/** Steps in order; Applied and No Response are the same step. */
const RANK: Record<string, number> = { "": 0, ยังไม่สมัคร: 0, Applied: 1, "No Response": 1, "Pre-Screening": 2, Interviewed: 3, Offered: 4 };

export function decideUpdate(
  current: { status: Status | ""; appliedDate: string | null; interviewAt: string | null },
  cls: EmailClassification,
  ctx: { ambiguous: boolean; emailDate: string },
): Decision {
  if (cls.category === "unrelated") return { action: "skip" };
  if (current.status === "Rejected / Cancelled") return { action: "review", why: "ใบสมัครนี้ปิดไปแล้ว (Rejected / Cancelled)" };
  if (ctx.ambiguous) return { action: "review", why: "อีเมลนี้ตรงกับหลายใบสมัคร" };
  if (!cls.confident || cls.category === "other") return { action: "review", why: "AI ไม่แน่ใจว่าอีเมลนี้หมายถึงอะไร" };

  const target = TARGET[cls.category]!;
  const forward = target === "Rejected / Cancelled" || (RANK[target] ?? 0) > (RANK[current.status] ?? 0);

  if (!forward) {
    // same step, e.g. a second email with the interview date
    if (cls.category === "interview" && cls.interviewAt && cls.interviewAt !== current.interviewAt) return { action: "update", interviewAt: cls.interviewAt };
    return { action: "skip" };
  }

  const out: Extract<Decision, { action: "update" }> = { action: "update", status: target };
  if (target === "Applied" && !current.appliedDate) out.appliedDate = ctx.emailDate;
  if (cls.category === "interview") {
    if (cls.interviewAt) out.interviewAt = cls.interviewAt;
    else out.needsReview = true; // never guess the date — the user checks the email
  }
  return out;
}
