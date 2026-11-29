// Safety net for month-only application periods ("Application Period: Batch 1: November - December").
// The prompt asks Gemini to turn these into the next upcoming closing date, but now and then it returns
// null instead. When it does, the same rule is applied here deterministically (the caller flags the
// result as uncertain, so the user confirms it). Only text under an application-period label is read —
// never the internship or interview months.

const MONTHS: [RegExp, number][] = [
  [/^(jan(uary)?|มกราคม|ม\.?ค\.?)$/i, 1],
  [/^(feb(ruary)?|กุมภาพันธ์|ก\.?พ\.?)$/i, 2],
  [/^(mar(ch)?|มีนาคม|มี\.?ค\.?)$/i, 3],
  [/^(apr(il)?|เมษายน|เม\.?ย\.?)$/i, 4],
  [/^(may|พฤษภาคม|พ\.?ค\.?)$/i, 5],
  [/^(jun(e)?|มิถุนายน|มิ\.?ย\.?)$/i, 6],
  [/^(jul(y)?|กรกฎาคม|ก\.?ค\.?)$/i, 7],
  [/^(aug(ust)?|สิงหาคม|ส\.?ค\.?)$/i, 8],
  [/^(sep(t(ember)?)?|กันยายน|ก\.?ย\.?)$/i, 9],
  [/^(oct(ober)?|ตุลาคม|ต\.?ค\.?)$/i, 10],
  [/^(nov(ember)?|พฤศจิกายน|พ\.?ย\.?)$/i, 11],
  [/^(dec(ember)?|ธันวาคม|ธ\.?ค\.?)$/i, 12],
];
// abbreviations ("มี.ค.") first, so a full-name alternative never swallows half of one
const MONTH_TOKEN = "([ก-๙]{1,3}\\.[ก-๙]{1,2}\\.?|[A-Za-z]{3,9}|[ก-๙]{2,9})";

const monthOf = (token: string): number | null => MONTHS.find(([re]) => re.test(token.trim()))?.[1] ?? null;

// Only labels that name the application window. A bare "รับสมัคร" is left out: "รับสมัครนักศึกษาฝึกงาน
// ช่วง มิ.ย. - ส.ค." is a heading whose months are the internship, not the application period.
const LABEL = /(application\s+period|apply\s+period|applications?\s+(open|close)|ระยะเวลารับสมัคร|ช่วงรับสมัคร|ช่วงเวลารับสมัคร|เปิดรับสมัคร|วันรับสมัคร|ปิดรับสมัคร)/i;
/** where the application section ends: the next numbered heading or another period/interview label */
const SECTION_END = /\n\s*(\d+\.|interview|internship\s+period|results?|ระยะเวลาฝึก|ช่วงฝึก|สัมภาษณ์|ประกาศผล)/i;

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function inferApplicationWindow(text: string, todayIso: string): { open: string; close: string } | null {
  const at = text.search(LABEL);
  if (at === -1) return null;
  let section = text.slice(at, at + 400);
  const end = section.slice(1).search(SECTION_END);
  if (end !== -1) section = section.slice(0, end + 1);

  const [ty, tm, td] = todayIso.split("-").map(Number);
  const windows: { open: string; close: string }[] = [];
  const range = new RegExp(`${MONTH_TOKEN}(?:\\s*[-–—]\\s*|\\s+to\\s+|\\s+ถึง\\s+)${MONTH_TOKEN}`, "gi");
  const covered: [number, number][] = [];

  /** A year written right after the months ("December 2025", "ธันวาคม 2570") — Buddhist-era years converted. */
  const yearAfter = (endIndex: number): number | null => {
    const m = section.slice(endIndex, endIndex + 10).match(/^\s*,?\s*(\d{4})\b/);
    if (!m) return null;
    const y = Number(m[1]);
    return y >= 2400 ? y - 543 : y;
  };

  const add = (startM: number, endM: number, year: number | null = null) => {
    // a written year is used as is (an old posting stays in the past); otherwise the next closing date on or after today
    let closeY = year ?? ty;
    if (year === null && (endM < tm || (endM === tm && lastDay(ty, endM) < td))) closeY++;
    const openY = startM > endM ? closeY - 1 : closeY;
    windows.push({ open: `${openY}-${pad(startM)}-01`, close: `${closeY}-${pad(endM)}-${pad(lastDay(closeY, endM))}` });
  };

  for (const m of section.matchAll(range)) {
    const a = monthOf(m[1]);
    const b = monthOf(m[2]);
    if (a && b) {
      add(a, b, yearAfter(m.index! + m[0].length));
      covered.push([m.index!, m.index! + m[0].length]);
    }
  }
  // single months ("Batch 2: July") outside the ranges already read
  for (const m of section.matchAll(new RegExp(MONTH_TOKEN, "gi"))) {
    if (covered.some(([s, e]) => m.index! >= s && m.index! < e)) continue;
    const month = monthOf(m[1]);
    if (month) add(month, month, yearAfter(m.index! + m[0].length));
  }

  if (!windows.length) return null;
  return windows.sort((x, y) => x.close.localeCompare(y.close))[0];
}
