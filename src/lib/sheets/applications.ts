// Read/write applications in the main "Intern Tracker" tab.
import type { Application } from "../types";
import type { SheetsApi } from "./api";
import { applicationToRow, cellsFor, headerIndex, rowToApplication, SHEET_NAME, type HeaderIndex } from "./columns";

async function load(api: SheetsApi): Promise<{ idx: HeaderIndex; width: number; apps: Application[] }> {
  const rows = await api.getValues(SHEET_NAME);
  const headers = rows[0] ?? [];
  const idx = headerIndex(headers);
  const apps: Application[] = [];
  rows.slice(1).forEach((row, i) => {
    const app = rowToApplication(row, idx, i + 2);
    if (app) apps.push(app);
  });
  return { idx, width: headers.length, apps };
}

/** All non-blank rows. Rows typed by hand without an id get one (written back in a single batch). */
export async function listApplications(api: SheetsApi): Promise<Application[]> {
  const { idx, apps } = await load(api);
  return ensureIds(api, apps, idx);
}

export async function ensureIds(api: SheetsApi, apps: Application[], idx: HeaderIndex): Promise<Application[]> {
  const missing = apps.filter((a) => !a.id);
  if (!missing.length) return apps;
  for (const a of missing) a.id = crypto.randomUUID();
  await api.updateCells(SHEET_NAME, missing.map((a) => ({ row: a.rowNumber, col: idx.id, value: a.id })));
  return apps;
}

export async function getApplication(api: SheetsApi, id: string): Promise<Application | null> {
  return (await listApplications(api)).find((a) => a.id === id) ?? null;
}

export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    return `${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return url.trim().replace(/[?#].*$/, "").replace(/\/+$/, "");
  }
}

export async function findByUrl(api: SheetsApi, url: string): Promise<Application | null> {
  if (!url.trim()) return null;
  const target = normalizeUrl(url);
  return (await listApplications(api)).find((a) => a.postingUrl && normalizeUrl(a.postingUrl) === target) ?? null;
}

export async function appendApplication(api: SheetsApi, app: Omit<Application, "id" | "rowNumber">): Promise<Application> {
  const { idx, width } = await load(api);
  const saved: Application = { ...app, id: crypto.randomUUID(), rowNumber: -1 };
  saved.rowNumber = await api.appendRow(SHEET_NAME, applicationToRow(saved, idx, width));
  return saved;
}

/**
 * Removes the application's row from the main tab. Its AI details and extraction log in the
 * hidden tabs are kept (the log is useful for measuring accuracy later).
 */
export async function deleteApplication(api: SheetsApi, id: string): Promise<void> {
  const { apps } = await load(api);
  const app = apps.find((a) => a.id === id);
  if (!app) throw new Error(`Application ${id} not found`);
  await api.deleteRow(SHEET_NAME, app.rowNumber);
}

/** Writes only the fields present in `patch`. */
export async function updateApplication(api: SheetsApi, id: string, patch: Partial<Application>): Promise<Application> {
  const { idx, apps } = await load(api);
  const current = apps.find((a) => a.id === id);
  if (!current) throw new Error(`Application ${id} not found`);
  const { id: _ignoredId, rowNumber: _ignoredRow, ...fields } = patch;
  void _ignoredId;
  void _ignoredRow;
  await api.updateCells(SHEET_NAME, cellsFor(fields, idx).map((c) => ({ row: current.rowNumber, ...c })));
  return { ...current, ...fields };
}
