// In-memory stand-in for the Google Sheets API, for tests.
import type { Cell, SheetsApi } from "@/lib/sheets/api";

export class FakeSheets implements SheetsApi {
  tabs = new Map<string, { hidden: boolean; rows: Cell[][] }>();

  constructor(init: Record<string, Cell[][]> = {}) {
    for (const [t, rows] of Object.entries(init)) this.tabs.set(t, { hidden: false, rows: rows.map((r) => [...r]) });
  }

  private tab(name: string) {
    const t = this.tabs.get(name);
    if (!t) throw new Error(`no tab ${name}`);
    return t;
  }

  async getValues(tab: string) {
    return this.tab(tab).rows.map((r) => {
      const copy = [...r];
      while (copy.length && (copy[copy.length - 1] === "" || copy[copy.length - 1] == null)) copy.pop();
      return copy;
    });
  }

  async appendRow(tab: string, row: Cell[]) {
    const t = this.tab(tab);
    t.rows.push([...row]);
    return t.rows.length;
  }

  async updateCells(tab: string, cells: { row: number; col: number; value: Cell }[]) {
    const t = this.tab(tab);
    for (const { row, col, value } of cells) {
      while (t.rows.length < row) t.rows.push([]);
      const r = t.rows[row - 1];
      while (r.length <= col) r.push("");
      r[col] = value;
    }
  }

  async deleteRow(tab: string, row: number) {
    this.tab(tab).rows.splice(row - 1, 1);
  }

  async listTabs() {
    return [...this.tabs.entries()].map(([title, t]) => ({ title, hidden: t.hidden }));
  }

  async addTab(title: string, hidden: boolean) {
    this.tabs.set(title, { hidden, rows: [] });
  }
}
