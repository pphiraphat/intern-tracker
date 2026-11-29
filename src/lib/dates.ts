// Date helpers. All dates in the app are plain "YYYY-MM-DD" strings (no time zone surprises).

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
// Google Sheets counts days from 1899-12-30.
const SHEETS_EPOCH_UTC = Date.UTC(1899, 11, 30);

/** Accepts only YYYY-MM-DD. Converts Buddhist-era years (พ.ศ.) to CE. Anything else → null. */
export function normalizeIsoDate(value: string | null): string | null {
  if (value == null) return null;
  const m = ISO.exec(value.trim());
  if (!m) return null;
  let year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year > 2400) year -= 543;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return toIso(d);
}

/** Converts a Google Sheets date serial number to YYYY-MM-DD. */
export function serialToIso(serial: number): string {
  return toIso(new Date(SHEETS_EPOCH_UTC + Math.floor(serial) * MS_PER_DAY));
}

/** Today's date as YYYY-MM-DD in the given time zone (default Bangkok). */
export function todayIso(tz = "Asia/Bangkok"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Whole days from `fromIso` to `toIso` (negative if `toIso` is earlier). */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / MS_PER_DAY);
}

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-11-30" → "30 พ.ย. 2026" (CE year, matching the Sheet). */
export function formatThaiDate(iso: string, opts: { year?: boolean } = {}): string {
  const [y, m, d] = iso.split("-").map(Number);
  const base = `${d} ${TH_MONTHS[m - 1]}`;
  return opts.year === false ? base : `${base} ${y}`;
}

/** Thai greeting by hour of day (0–23). */
export function greetingFor(hour: number): string {
  if (hour < 12) return "สวัสดีตอนเช้า";
  if (hour < 18) return "สวัสดีตอนบ่าย";
  return "สวัสดีตอนเย็น";
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
