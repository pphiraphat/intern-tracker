// The few Google Sheets operations the app needs, behind a small interface.
// Real implementation below; tests use an in-memory fake (tests/fakeSheets.ts).
import { google, type sheets_v4 } from "googleapis";

export type Cell = string | number | boolean | null | undefined;

export interface SheetsApi {
  /** All rows of a tab. Dates come back as serial numbers; trailing empty cells may be omitted. */
  getValues(tab: string): Promise<Cell[][]>;
  /**
   * Writes one row into the first empty row after the data (keeping that row's formatting and dropdowns);
   * returns its 1-based row number. raw=true stores text exactly (no formula/date parsing).
   */
  appendRow(tab: string, row: Cell[], opts?: { raw?: boolean }): Promise<number>;
  /** Writes individual cells. row is 1-based, col is 0-based. */
  updateCells(tab: string, cells: { row: number; col: number; value: Cell }[]): Promise<void>;
  /** Removes a whole row (1-based); rows below move up. */
  deleteRow(tab: string, row: number): Promise<void>;
  listTabs(): Promise<{ title: string; hidden: boolean }[]>;
  addTab(title: string, hidden: boolean): Promise<void>;
}

export function colLetter(col: number): string {
  let s = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const q = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

export class GoogleSheetsApi implements SheetsApi {
  constructor(private sheets: sheets_v4.Sheets, private spreadsheetId: string) {}

  static fromServiceAccount(email: string, privateKey: string, spreadsheetId: string): GoogleSheetsApi {
    const auth = new google.auth.JWT({ email, key: privateKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
    return new GoogleSheetsApi(google.sheets({ version: "v4", auth }), spreadsheetId);
  }

  async getValues(tab: string): Promise<Cell[][]> {
    const res = await this.sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: q(tab),
      valueRenderOption: "UNFORMATTED_VALUE",
      dateTimeRenderOption: "SERIAL_NUMBER",
    });
    return (res.data.values ?? []) as Cell[][];
  }

  async appendRow(tab: string, row: Cell[], opts: { raw?: boolean } = {}): Promise<number> {
    const res = await this.sheets.spreadsheets.values.append({
      spreadsheetId: this.spreadsheetId,
      range: `${q(tab)}!A1`,
      valueInputOption: opts.raw ? "RAW" : "USER_ENTERED",
      // OVERWRITE fills the next empty row. INSERT_ROWS would insert a new row under the last data row,
      // copying the header's dark styling onto it and pushing the pre-formatted rows (with dropdowns) down.
      insertDataOption: "OVERWRITE",
      requestBody: { values: [row.map((c) => c ?? "")] },
    });
    const m = /!\$?[A-Z]+\$?(\d+)/.exec(res.data.updates?.updatedRange ?? "");
    return m ? Number(m[1]) : -1;
  }

  async updateCells(tab: string, cells: { row: number; col: number; value: Cell }[]): Promise<void> {
    if (!cells.length) return;
    await this.sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: this.spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: cells.map(({ row, col, value }) => ({ range: `${q(tab)}!${colLetter(col)}${row}`, values: [[value ?? ""]] })),
      },
    });
  }

  async deleteRow(tab: string, row: number) {
    const res = await this.sheets.spreadsheets.get({ spreadsheetId: this.spreadsheetId, fields: "sheets.properties(sheetId,title)" });
    const sheetId = res.data.sheets?.find((s) => s.properties?.title === tab)?.properties?.sheetId;
    if (sheetId == null) throw new Error(`Tab ${tab} not found`);
    await this.sheets.spreadsheets.batchUpdate({
      spreadsheetId: this.spreadsheetId,
      requestBody: { requests: [{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: row - 1, endIndex: row } } }] },
    });
  }

  async listTabs() {
    const res = await this.sheets.spreadsheets.get({ spreadsheetId: this.spreadsheetId, fields: "sheets.properties(title,hidden)" });
    return (res.data.sheets ?? []).map((s) => ({ title: s.properties?.title ?? "", hidden: !!s.properties?.hidden }));
  }

  async addTab(title: string, hidden: boolean) {
    await this.sheets.spreadsheets.batchUpdate({
      spreadsheetId: this.spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title, hidden } } }] },
    });
  }
}
