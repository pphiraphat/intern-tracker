// POST /api/gmail/ingest — the Apps Script sends new Gmail messages here every hour (spec §6.3).
// For each message: match it to an application → ask Gemini what it means → apply the status rules
// (spec §8.2) → record it in "_updates" for the dashboard card. Gmail is only read; nothing is sent,
// moved or labelled. Emails that match no application never reach Gemini.
import { z } from "zod";
import type { CalendarApi } from "../calendar/api";
import { reconcileCalendar } from "../calendar/reconcile";
import type { Generate } from "../extract/extractPosting";
import { classifyEmail, EMAIL_PROMPT_VERSION } from "../gmail/classify";
import { decideUpdate } from "../gmail/decide";
import { matchEmail } from "../gmail/match";
import type { SheetsApi } from "../sheets/api";
import { listApplications, updateApplication } from "../sheets/applications";
import { MAX_CELL_CHARS } from "../sheets/system";
import { addUpdate, processedMessageIds } from "../sheets/updates";
import type { Application } from "../types";
import { secretMatches } from "./calendarSync";
import type { HandlerResult } from "./handlers";

/** Per request; the script sends bigger inboxes in several requests. */
export const MAX_MESSAGES = 25;

const IngestBody = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().min(1),
        threadId: z.string(),
        from: z.string(),
        subject: z.string(),
        date: z.string(),
        body: z.string().transform((b) => b.slice(0, 5000)),
      }),
    )
    .max(MAX_MESSAGES),
});

/** Appends a line to the notes, dropping the oldest lines if the cell would get too big for Sheets. */
export function appendNote(notes: string, line: string): string {
  let out = notes ? `${notes}\n${line}` : line;
  while (out.length > MAX_CELL_CHARS) {
    const cut = out.indexOf("\n");
    out = cut === -1 ? out.slice(-MAX_CELL_CHARS) : out.slice(cut + 1);
  }
  return out;
}

/** "2026-11-29T03:00:00Z" → "2026-11-29" in Thai time (falls back to today for odd dates). */
export function bangkokDate(iso: string, fallback: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? fallback : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
}

export async function handleGmailIngest(
  givenSecret: string | null,
  body: unknown,
  deps: { secret: string | undefined; sheets: SheetsApi; generate: Generate; todayIso: string; calendar: { api: CalendarApi; appUrl: string | null } | null },
): Promise<HandlerResult> {
  if (!secretMatches(givenSecret, deps.secret)) return { status: 401, body: { error: "unauthorized" } };
  const parsed = IngestBody.safeParse(body);
  if (!parsed.success) return { status: 400, body: { error: "bad_request" } };

  const done = await processedMessageIds(deps.sheets);
  const apps = await listApplications(deps.sheets);
  const counts = { received: parsed.data.messages.length, matched: 0, updated: 0, review: 0, skipped: 0 };

  for (const email of parsed.data.messages) {
    if (done.has(email.id)) continue;
    const match = matchEmail(email, apps);
    if (!match.apps.length) continue;
    counts.matched++;

    const app = match.apps[0];
    const emailDate = bangkokDate(email.date, deps.todayIso);
    let cls;
    try {
      cls = await classifyEmail(app, email, deps.generate, deps.todayIso);
    } catch (e) {
      console.error("[gmail] classify failed:", e instanceof Error ? e.message : e);
      return { status: 502, body: { error: "ai_error", ...counts } }; // not recorded → retried next run
    }
    let decision = decideUpdate(app, cls, { ambiguous: match.apps.length > 1, emailDate });
    // Anyone can write an email that mentions a company name (newsletters, spam, a crafted message),
    // so a name-only match may suggest a change but never makes one.
    if (decision.action === "update" && match.by === "name") decision = { action: "review", why: "จับคู่จากชื่อบริษัทเท่านั้น — ตรวจว่าใช่อีเมลจากบริษัทจริง" };
    const record = { messageId: email.id, threadId: email.threadId, appId: app.id, company: app.company, receivedAt: email.date, promptVersion: EMAIL_PROMPT_VERSION };

    if (decision.action === "skip") {
      counts.skipped++;
      await addUpdate(deps.sheets, { ...record, state: "skipped", status: "", meta: cls.reason });
    } else if (decision.action === "review") {
      counts.review++;
      const company = match.apps.length > 1 ? match.apps.map((a) => a.company).join(" / ") : app.company;
      await addUpdate(deps.sheets, { ...record, company, state: "new", status: "", meta: `${cls.reason} · ${decision.why}` });
    } else {
      counts.updated++;
      const [, mm, dd] = emailDate.split("-");
      const patch: Partial<Application> = { notes: appendNote(app.notes, `[Gmail ${dd}/${mm}] ${cls.reason}`) };
      if (decision.status) patch.status = decision.status;
      if (decision.appliedDate) patch.appliedDate = decision.appliedDate;
      if (decision.interviewAt) patch.interviewAt = decision.interviewAt;
      const updated = await updateApplication(deps.sheets, app.id, patch);
      Object.assign(app, updated); // later emails in this batch see the new status
      if (deps.calendar) {
        await reconcileCalendar(deps.sheets, deps.calendar.api, [updated], deps.calendar.appUrl, [updated.id]).catch((e) =>
          console.error("[gmail] calendar sync failed:", e instanceof Error ? e.message : e),
        );
      }
      const meta = decision.needsReview ? `${cls.reason} · ไม่ระบุวันสัมภาษณ์ชัดเจน — ตรวจอีเมล` : cls.reason;
      await addUpdate(deps.sheets, { ...record, state: "new", status: updated.status, meta });
    }
  }
  return { status: 200, body: counts };
}
