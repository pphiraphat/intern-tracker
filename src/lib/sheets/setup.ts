// Brings the spreadsheet to the shape the app expects. Safe to run any number of times:
// it only adds what's missing (a new spreadsheet gets the main tab and all headers) and never renames,
// reorders or deletes anything.
import type { SheetsApi } from "./api";
import { ADDED_HEADERS, ORIGINAL_HEADERS, SHEET_NAME } from "./columns";
import { DETAILS_HEADERS, DETAILS_SHEET, EXTRACTIONS_HEADERS, EXTRACTIONS_SHEET } from "./system";

export async function setupSheet(api: SheetsApi): Promise<string[]> {
  const actions: string[] = [];

  // A fresh spreadsheet (someone cloning the project): create the main tab and write every header.
  if (!(await api.listTabs()).some((t) => t.title === SHEET_NAME)) {
    await api.addTab(SHEET_NAME, false);
    actions.push(`created tab ${SHEET_NAME}`);
  }
  let header = ((await api.getValues(SHEET_NAME))[0] ?? []).map((h) => String(h ?? "").trim());
  if (!header.some(Boolean)) {
    const all = [...ORIGINAL_HEADERS, ...ADDED_HEADERS];
    await api.updateCells(SHEET_NAME, all.map((value, col) => ({ row: 1, col, value })));
    actions.push(`wrote headers: ${all.join(", ")}`);
    header = all;
  }
  const missingOriginal = ORIGINAL_HEADERS.filter((h) => !header.includes(h));
  if (missingOriginal.length) throw new Error(`Main sheet is missing original column(s): ${missingOriginal.join(", ")}`);
  const toAdd = ADDED_HEADERS.filter((h) => !header.includes(h));
  if (toAdd.length) {
    await api.updateCells(SHEET_NAME, toAdd.map((h, i) => ({ row: 1, col: header.length + i, value: h })));
    actions.push(`added column(s): ${toAdd.join(", ")}`);
  }

  const tabs = await api.listTabs();
  for (const [title, headers] of [[DETAILS_SHEET, DETAILS_HEADERS], [EXTRACTIONS_SHEET, EXTRACTIONS_HEADERS]] as const) {
    if (!tabs.some((t) => t.title === title)) {
      await api.addTab(title, true);
      await api.updateCells(title, headers.map((h, col) => ({ row: 1, col, value: h })));
      actions.push(`created hidden tab ${title}`);
    }
  }
  return actions;
}
