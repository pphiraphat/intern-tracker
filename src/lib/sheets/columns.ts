// Converts between a row of the "Intern Tracker" sheet and an Application object.
// Columns are found by HEADER NAME (not position), so reordering columns in the sheet is safe.
import { normalizeIsoDate } from "../dates";
import { STATUSES, type Application, type Status } from "../types";

export const SHEET_NAME = "Intern Tracker";
export const ORIGINAL_HEADERS = ["บริษัท", "ตำแหน่ง", "ประเภท", "วันปิดรับสมัคร", "วันที่สมัคร", "ช่องทางสมัคร", "สถานะ", "ลิงก์ประกาศ", "หมายเหตุ"] as const;
export const ADDED_HEADERS = ["id", "อีเมลติดต่อ", "วันสัมภาษณ์"] as const;

const FIELD_HEADER = {
  company: "บริษัท",
  position: "ตำแหน่ง",
  programType: "ประเภท",
  applyClose: "วันปิดรับสมัคร",
  appliedDate: "วันที่สมัคร",
  applyChannel: "ช่องทางสมัคร",
  status: "สถานะ",
  postingUrl: "ลิงก์ประกาศ",
  notes: "หมายเหตุ",
  id: "id",
  contacts: "อีเมลติดต่อ",
  interviewAt: "วันสัมภาษณ์",
} as const;

export type Field = keyof typeof FIELD_HEADER;
export type HeaderIndex = Record<Field, number>;
type Cell = string | number | boolean | null | undefined;

const SHEETS_EPOCH_UTC = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 86_400_000;

/** Finds each field's column from the header row. Throws listing any missing headers. */
export function headerIndex(headers: readonly unknown[]): HeaderIndex {
  const trimmed = headers.map((h) => String(h ?? "").trim());
  const missing: string[] = [];
  const idx = {} as HeaderIndex;
  for (const [field, header] of Object.entries(FIELD_HEADER) as [Field, string][]) {
    const i = trimmed.indexOf(header);
    if (i === -1) missing.push(header);
    idx[field] = i;
  }
  if (missing.length) throw new Error(`Sheet is missing header(s): ${missing.join(", ")}`);
  return idx;
}

/** One sheet row → Application. Returns null for a fully blank row. Dates come in as serial numbers. */
export function rowToApplication(row: readonly Cell[], idx: HeaderIndex, rowNumber: number): Application | null {
  if (!row.some((c) => String(c ?? "").trim() !== "")) return null;
  const text = (f: Field) => String(row[idx[f]] ?? "").trim();
  const status = text("status");
  return {
    id: text("id"),
    rowNumber,
    company: text("company"),
    position: text("position"),
    programType: text("programType"),
    applyClose: toDate(row[idx.applyClose]),
    appliedDate: toDate(row[idx.appliedDate]),
    applyChannel: text("applyChannel"),
    status: (STATUSES as readonly string[]).includes(status) ? (status as Status) : "",
    postingUrl: text("postingUrl"),
    notes: text("notes"),
    contacts: text("contacts"),
    interviewAt: toDateTime(row[idx.interviewAt]),
  };
}

/**
 * Value as written to the sheet (USER_ENTERED, so dates are parsed). Text starting with = + - @
 * gets a leading apostrophe so Sheets keeps it as text instead of running it as a formula
 * (posting text is untrusted).
 */
function cellValue(field: Field, value: unknown): string {
  if (value == null) return "";
  const s = field === "interviewAt" ? String(value).replace("T", " ") : String(value);
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

/** Application (or part of one) → full row array for writing with valueInputOption USER_ENTERED. */
export function applicationToRow(app: Partial<Application>, idx: HeaderIndex, width: number): string[] {
  const row: string[] = Array.from({ length: width }, () => "");
  for (const field of Object.keys(FIELD_HEADER) as Field[]) row[idx[field]] = cellValue(field, app[field]);
  return row;
}

/** Only the given fields (id excluded): [{ column index, value }]. */
export function cellsFor(app: Partial<Application>, idx: HeaderIndex): { col: number; value: string }[] {
  return (Object.keys(FIELD_HEADER) as Field[]).filter((f) => f in app && f !== "id").map((f) => ({ col: idx[f], value: cellValue(f, app[f]) }));
}

function toDate(cell: Cell): string | null {
  if (typeof cell === "number") return new Date(SHEETS_EPOCH_UTC + Math.floor(cell) * MS_PER_DAY).toISOString().slice(0, 10);
  const s = String(cell ?? "").trim();
  return s ? normalizeIsoDate(s.slice(0, 10)) : null;
}

function toDateTime(cell: Cell): string | null {
  if (typeof cell === "number") {
    const iso = new Date(SHEETS_EPOCH_UTC + Math.round(cell * MS_PER_DAY)).toISOString();
    return cell % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 16);
  }
  const s = String(cell ?? "").trim();
  if (!s) return null;
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(s);
  return m ? (m[2] ? `${m[1]}T${m[2]}` : m[1]) : null;
}
