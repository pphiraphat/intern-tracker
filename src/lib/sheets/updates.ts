// Hidden "_updates" tab: what Gmail sync found, shown in the dashboard's "อัปเดตใหม่" card.
// One row per processed email, so the same message is never handled twice.
//   state: new (in the card) · seen (acknowledged) · skipped (not about the application — never shown)
//   status: the status the application was moved to; empty = "ต้องตรวจ" (needs the user's eye) — the user can
//           then pick the email's outcome on the dashboard, which fills it in (see resolveUpdate)
import type { Status, UpdateItem } from "../types";
import { STATUSES } from "../types";
import type { SheetsApi } from "./api";

export const UPDATES_SHEET = "_updates";
export const UPDATES_HEADERS = ["id", "messageId", "threadId", "appId", "company", "state", "status", "meta", "receivedAt", "createdAt", "promptVersion"];
export type UpdateState = "new" | "seen" | "skipped";

export type UpdateRecord = {
  messageId: string;
  threadId: string;
  appId: string;
  company: string;
  state: UpdateState;
  status: Status | "";
  meta: string;
  receivedAt: string;
  promptVersion: string;
};

const col = (name: string) => UPDATES_HEADERS.indexOf(name);

async function ensureTab(api: SheetsApi): Promise<void> {
  if ((await api.listTabs()).some((t) => t.title === UPDATES_SHEET)) return;
  await api.addTab(UPDATES_SHEET, true);
  await api.updateCells(UPDATES_SHEET, UPDATES_HEADERS.map((value, c) => ({ row: 1, col: c, value })));
}

async function rows(api: SheetsApi): Promise<string[][]> {
  if (!(await api.listTabs()).some((t) => t.title === UPDATES_SHEET)) return [];
  return (await api.getValues(UPDATES_SHEET)).slice(1).map((r) => UPDATES_HEADERS.map((_, i) => String(r[i] ?? "")));
}

export async function processedMessageIds(api: SheetsApi): Promise<Set<string>> {
  return new Set((await rows(api)).map((r) => r[col("messageId")]).filter(Boolean));
}

export async function addUpdate(api: SheetsApi, u: UpdateRecord): Promise<void> {
  await ensureTab(api);
  await api.appendRow(
    UPDATES_SHEET,
    [crypto.randomUUID(), u.messageId, u.threadId, u.appId, u.company, u.state, u.status, u.meta, u.receivedAt, new Date().toISOString(), u.promptVersion],
    { raw: true },
  );
}

export const gmailUrl = (messageId: string) => `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(messageId)}`;

/** An email matched to several applications is stored with all their names ("A / B"): no single app then. */
const singleAppId = (r: string[]) => (r[col("appId")] && !r[col("company")].includes(" / ") ? r[col("appId")] : null);

export type StoredUpdate = { row: number; id: string; appId: string | null; state: string; status: string; meta: string; receivedAt: string };

export async function getUpdate(api: SheetsApi, id: string): Promise<StoredUpdate | null> {
  const all = await rows(api);
  const i = all.findIndex((r) => r[col("id")] === id);
  if (i === -1) return null;
  const r = all[i];
  return { row: i + 2, id, appId: singleAppId(r), state: r[col("state")], status: r[col("status")], meta: r[col("meta")], receivedAt: r[col("receivedAt")] };
}

/** Records the outcome the user picked for a "ต้องตรวจ" email. */
export async function setUpdateStatus(api: SheetsApi, u: StoredUpdate, status: Status): Promise<void> {
  await api.updateCells(UPDATES_SHEET, [{ row: u.row, col: col("status"), value: status }]);
}

/** Items for the dashboard card, newest first. */
export async function listNewUpdates(api: SheetsApi): Promise<UpdateItem[]> {
  return (await rows(api))
    .filter((r) => r[col("state")] === "new")
    .reverse()
    .map((r) => {
      const status = r[col("status")];
      return {
        id: r[col("id")],
        company: r[col("company")],
        status: (STATUSES as readonly string[]).includes(status) ? (status as Status) : null,
        appId: singleAppId(r),
        meta: r[col("meta")],
        gmailUrl: gmailUrl(r[col("messageId")]),
      };
    });
}

/** Acknowledge (seen) or undo (new) card items. */
export async function setUpdateState(api: SheetsApi, ids: string[], state: "new" | "seen"): Promise<number> {
  const all = await rows(api);
  const cells = all.flatMap((r, i) => (ids.includes(r[col("id")]) && r[col("state")] !== "skipped" ? [{ row: i + 2, col: col("state"), value: state }] : []));
  if (cells.length) await api.updateCells(UPDATES_SHEET, cells);
  return cells.length;
}
