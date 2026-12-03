// The instructions sent to Gemini with each posting. Bump PROMPT_VERSION whenever the
// wording changes, so saved extractions (in _extractions) say which prompt produced them.
// v2: worked date examples (flash-lite treated "15 ม.ค. 2570" as year-less)
// v3: company/position may be null instead of "Unknown"
// v4: page URL/title as hints; application period vs internship period; apply links → channel
// v5: year-less dates / month ranges → next upcoming date, flagged (user decision; was: leave null)
// v6: a program name is not a position → position null (user fills it in)
// v7: posting may be an image; several positions → position null + list in notes; QR codes are not read
// v8: text + the post's picture together (Chrome extension): read both
export const PROMPT_VERSION = "v8";

/**
 * Next month/day on or after today, as YYYY-MM-DD (used to build the prompt's examples).
 * sameCycleStart: for the opening month of a range, keep the cycle of the closing date even if the
 * opening day is already past (Nov 1 when today is Nov 28 → this year's Nov 1, not next year's).
 */
export function nextOccurrence(todayIso: string, month: number, day: number, sameCycleStart = false): string {
  const [y] = todayIso.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const candidate = `${y}-${pad(month)}-${pad(day)}`;
  return candidate >= todayIso || sameCycleStart ? candidate : `${y + 1}-${pad(month)}-${pad(day)}`;
}

export type PageContext = { url?: string | null; title?: string | null };

export function buildPrompt(postingText: string, todayIso: string, page: PageContext = {}): string {
  const context = [page.url ? `Page URL: ${page.url}` : "", page.title ? `Page title: ${page.title}` : ""].filter(Boolean).join("\n");
  return `You extract structured data from ONE internship job posting (Thai or English).
Today is ${todayIso}. Answer ONLY with JSON matching the given schema.

Rules — follow strictly:
1. NEVER guess. If the posting does not state a value, return null (or [] for lists)
   and add that field's name to "uncertainFields". A wrong deadline is worse than an empty one.
2. If a value is stated but ambiguous, still fill your best reading AND add the field to "uncertainFields".
3. Dates must be YYYY-MM-DD in the Gregorian (CE) year. Convert Buddhist-era years (พ.ศ.) by subtracting 543
   (e.g. พ.ศ. 2569 → 2026).
   A 4-digit year of 2400 or more is a Buddhist-era year: it IS a year — convert it, do not treat the date as year-less.
4. If a date has no year, or only months are given (e.g. "ปิดรับ 15 ม.ค.", "Application Period: November - December"),
   use the NEXT upcoming date on or after today: for a month range, the LAST day of the closing month.
   Always add that field to "uncertainFields" (the user will confirm it) and copy the original wording into "notes".
   Examples (today is ${todayIso}):
   - "15 ม.ค. 2570" → "2027-01-15"
   - "15 มกราคม 2027" → "2027-01-15"
   - "31/12/2569" → "2026-12-31"
   - "15 ม.ค." → "${nextOccurrence(todayIso, 1, 15)}" (flag applyClose)
   - "November - December" → applyClose "${nextOccurrence(todayIso, 12, 31)}", applyOpen "${nextOccurrence(todayIso, 11, 1, true)}" (flag both)
   If even the month is unclear (e.g. "รับสมัครตลอดปี"), use null.
5. Two different periods — do not mix them up:
   - "Application Period" / ช่วงรับสมัคร / ระยะเวลารับสมัคร = when applications open/close → applyOpen / applyClose
     (and its wording, e.g. "Batch 1: November - December", into "notes" when it has no exact dates).
   - "Internship Period" / ช่วงฝึกงาน / ระยะเวลาฝึกงาน = when the internship itself happens → "period"
     (e.g. "Batch 1: May onwards; Batch 2: November onwards"). "duration" = how long it lasts (e.g. "4 months").
6. programType: "Summer", "Co-op", or "Both" when the posting says so (สหกิจศึกษา / co-operative education = Co-op).
   The page URL and title below count as part of the posting (e.g. a URL containing "co-operative" or "coop" → Co-op).
   Otherwise "Unknown" and add "programType" to "uncertainFields".
7. track: pick the closest of Software / AI / Data / IoT / Other from the role itself.
8. applyEmail: only an email address written in the posting for applying; otherwise null.
9. applyChannel: how to apply, in a few words. If an "apply links" section is given, use it:
   e.g. a line.me / lin.ee link → "LINE <link>", a Google Form → "Google Form <link>", the company's own site → "company website <link>".
10. Keep company and position names as written in the posting. If the posting does not name the company
    (or the position), return null — never "Unknown", "N/A" or similar. The position is the job role (e.g. "Data Analyst Intern",
    "Marketing"). A program name (e.g. "Co-operative Education Program") is NOT a position: when the posting names no specific
    role, return position null so the user can fill it in.
11. Write other text fields in the posting's language, short and factual.
12. If the posting lists SEVERAL positions, return position null (the user picks one) and put the list into "notes",
    e.g. "Positions: AI Engineer, Data Analyst, ...". Pick track from the overall theme.
13. The posting may be an image (a poster). Read all its text. A QR code cannot be read: never invent a link for it —
    leave applyChannel null unless a link or channel is written as text.
${context ? `\n${context}\n` : ""}
Posting:
"""
${postingText}
"""`;
}
