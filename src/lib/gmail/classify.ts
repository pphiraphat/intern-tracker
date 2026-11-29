// Asks Gemini what an HR email means for one application (spec §6.3). Only the subject and the start
// of the body are sent. The answer is validated; a bad answer throws so the batch is retried later.
import { z } from "zod";
import { normalizeIsoDate } from "../dates";
import type { Generate } from "../extract/extractPosting";
import type { Status } from "../types";
import { EMAIL_CATEGORIES, type EmailClassification } from "./decide";
import type { IncomingEmail } from "./match";

/** Bump when the wording changes (saved with each update for later accuracy checks). */
export const EMAIL_PROMPT_VERSION = "e1";
const BODY_CHARS = 3000;

export const EmailClassificationSchema = z.object({
  category: z.enum(EMAIL_CATEGORIES),
  confident: z.boolean(),
  interviewAt: z.string().nullable(),
  reason: z.string(),
});
export const emailJsonSchema = z.toJSONSchema(EmailClassificationSchema);

export function buildEmailPrompt(app: { company: string; position: string; status: Status | "" }, email: IncomingEmail, todayIso: string): string {
  return `You read ONE email about an internship application and say what it means. Today is ${todayIso}.
Answer ONLY with JSON matching the schema.

The application: company "${app.company}"${app.position ? `, position "${app.position}"` : ""}, current status "${app.status || "ยังไม่สมัคร"}".

category — pick one:
- "unrelated": not about this application (newsletter, marketing, job alerts, other companies, a different person)
- "acknowledged": confirms the application was received
- "assessment": an online test, assignment, or passing the first screening
- "interview": invites to or schedules an interview
- "offer": a job/internship offer
- "rejected": not moving forward / position closed / application cancelled
- "other": about this application but none of the above (questions, document requests, reminders)

confident: true only if the meaning is clear. If unsure, false.
interviewAt: only for "interview", and only if the email states the date clearly: "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm"
(24-hour, the time as written in the email, Thai time). Convert Buddhist-era years (subtract 543). If several dates are
offered for you to choose, or the date is unclear, use null. NEVER guess a date.
reason: one short sentence in Thai saying what the email says (e.g. "เชิญสัมภาษณ์ 10 ม.ค. 13:30 ทาง Zoom").

Email:
From: ${email.from}
Date: ${email.date}
Subject: ${email.subject}
"""
${email.body.slice(0, BODY_CHARS)}
"""`;
}

function normalizeInterview(v: string | null): string | null {
  if (!v) return null;
  const m = v.trim().match(/^(\d{4}-\d{2}-\d{2})(T(\d{2}):(\d{2}))?$/);
  if (!m) return null;
  const date = normalizeIsoDate(m[1]); // BE → CE, rejects impossible dates
  if (!date) return null;
  if (!m[2]) return date;
  const hh = Number(m[3]);
  const mm = Number(m[4]);
  return hh < 24 && mm < 60 ? `${date}T${m[3]}:${m[4]}` : date;
}

export async function classifyEmail(
  app: { company: string; position: string; status: Status | "" },
  email: IncomingEmail,
  generate: Generate,
  todayIso: string,
): Promise<EmailClassification> {
  const raw = await generate(buildEmailPrompt(app, email, todayIso));
  const parsed = EmailClassificationSchema.parse(JSON.parse(raw)); // throws on bad output
  const interviewAt = normalizeInterview(parsed.interviewAt);
  return { ...parsed, interviewAt };
}
