import { describe, expect, it } from "vitest";
import type { sheets_v4 } from "googleapis";
import { GoogleSheetsApi } from "@/lib/sheets/api";

function stubSheets(updatedRange: string) {
  const calls: Record<string, unknown>[] = [];
  const sheets = {
    spreadsheets: {
      values: {
        append: async (params: Record<string, unknown>) => {
          calls.push(params);
          return { data: { updates: { updatedRange } } };
        },
      },
    },
  } as unknown as sheets_v4.Sheets;
  return { sheets, calls };
}

describe("GoogleSheetsApi.appendRow", () => {
  it("fills the next empty row instead of inserting a new one (keeps the sheet's row formatting and dropdowns)", async () => {
    const { sheets, calls } = stubSheets("'Intern Tracker'!A2:L2");
    const row = await new GoogleSheetsApi(sheets, "sid").appendRow("Intern Tracker", ["SCG"]);
    expect(row).toBe(2);
    expect(calls[0]).toMatchObject({ insertDataOption: "OVERWRITE", valueInputOption: "USER_ENTERED", range: "'Intern Tracker'!A1" });
  });

  it("uses RAW for system tabs", async () => {
    const { sheets, calls } = stubSheets("'_details'!A5:B5");
    expect(await new GoogleSheetsApi(sheets, "sid").appendRow("_details", ["id", "{}"], { raw: true })).toBe(5);
    expect(calls[0]).toMatchObject({ valueInputOption: "RAW", insertDataOption: "OVERWRITE" });
  });
});
