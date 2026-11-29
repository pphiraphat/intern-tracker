// Brings Google Calendar in line with the whole Sheet, touching only what changed.
// Needed because the Sheet can be edited directly (not through the app), which no save handler sees.
// A hidden tab remembers a fingerprint of every event last written; each run compares the events the
// Sheet asks for now against it: changed → update, no longer wanted → delete (also rows deleted from
// the Sheet), unchanged → no Calendar call at all. A failed event keeps its old fingerprint, so it is
// retried on the next run.
import { createHash } from "node:crypto";
import type { SheetsApi } from "../sheets/api";
import type { Application } from "../types";
import type { CalendarApi } from "./api";
import { eventIds, plannedEvents, type CalendarEvent } from "./events";

export const CALENDAR_STATE_SHEET = "_calendar";
const HEADERS = ["eventId", "fingerprint"];

const fingerprint = (e: CalendarEvent) => createHash("sha1").update(JSON.stringify(e)).digest("hex").slice(0, 16);

async function readState(sheets: SheetsApi): Promise<Map<string, string>> {
  if (!(await sheets.listTabs()).some((t) => t.title === CALENDAR_STATE_SHEET)) {
    await sheets.addTab(CALENDAR_STATE_SHEET, true);
    await sheets.updateCells(CALENDAR_STATE_SHEET, HEADERS.map((value, col) => ({ row: 1, col, value })));
    return new Map();
  }
  const rows = await sheets.getValues(CALENDAR_STATE_SHEET);
  return new Map(rows.slice(1).filter((r) => String(r[0] ?? "").trim()).map((r) => [String(r[0]).trim(), String(r[1] ?? "")]));
}

/** Rewrites the state tab; rows left over from a longer previous list are blanked. */
async function writeState(sheets: SheetsApi, state: Map<string, string>, previousCount: number): Promise<void> {
  const entries = [...state.entries()];
  const cells: { row: number; col: number; value: string }[] = [];
  entries.forEach(([id, fp], i) => cells.push({ row: i + 2, col: 0, value: id }, { row: i + 2, col: 1, value: fp }));
  for (let i = entries.length; i < previousCount; i++) cells.push({ row: i + 2, col: 0, value: "" }, { row: i + 2, col: 1, value: "" });
  if (cells.length) await sheets.updateCells(CALENDAR_STATE_SHEET, cells);
}

export type ReconcileResult = { updated: number; removed: number; failed: number };

/**
 * `onlyAppIds`: limit the check to these applications (a save, a delete, a Gmail update) so their events
 * are written AND remembered here — otherwise deleting the row later in the Sheet would leave the event
 * behind. An id in the list that has no app in `apps` means "deleted": its events are removed.
 * Without it, the whole Sheet is checked (dashboard, Apps Script, sync:calendar).
 */
export async function reconcileCalendar(
  sheets: SheetsApi,
  cal: CalendarApi,
  apps: Application[],
  appUrl: string | null,
  onlyAppIds?: string[],
): Promise<ReconcileResult> {
  const previous = await readState(sheets);
  const next = new Map(previous);
  const result: ReconcileResult = { updated: 0, removed: 0, failed: 0 };

  const wanted = new Map<string, CalendarEvent | null>();
  const inScope = onlyAppIds ? apps.filter((a) => onlyAppIds.includes(a.id)) : apps;
  for (const app of inScope) {
    if (!app.id) continue; // ids are assigned when the list is read; picked up next time
    for (const { id, event } of plannedEvents(app, appUrl)) wanted.set(id, event);
  }
  if (onlyAppIds) {
    // scoped: only these applications' own event ids can be removed
    for (const appId of onlyAppIds) for (const id of Object.values(eventIds(appId))) if (!wanted.has(id)) wanted.set(id, null);
  } else {
    // events we created for rows that are no longer in the Sheet
    for (const id of previous.keys()) if (!wanted.has(id)) wanted.set(id, null);
  }

  for (const [id, event] of wanted) {
    try {
      if (event) {
        const fp = fingerprint(event);
        if (previous.get(id) === fp) continue;
        await cal.upsert(id, event);
        next.set(id, fp);
        result.updated++;
      } else if (previous.has(id)) {
        await cal.remove(id);
        next.delete(id);
        result.removed++;
      }
    } catch (e) {
      result.failed++;
      console.error(`[calendar] ${id}:`, e instanceof Error ? e.message : e);
    }
  }

  if (result.updated || result.removed) await writeState(sheets, next, previous.size);
  return result;
}
