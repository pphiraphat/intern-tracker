import { describe, expect, it } from "vitest";
import { applicationToRow, cellsFor, headerIndex, ORIGINAL_HEADERS, ADDED_HEADERS, rowToApplication } from "@/lib/sheets/columns";

const HEADERS = [...ORIGINAL_HEADERS, ...ADDED_HEADERS];

describe("headerIndex", () => {
  it("maps every field by header name", () => {
    const idx = headerIndex(HEADERS);
    expect(idx.company).toBe(0);
    expect(idx.id).toBe(9);
    expect(idx.interviewAt).toBe(11);
  });
  it("works when columns are reordered", () => {
    const shuffled = [...HEADERS].reverse();
    const idx = headerIndex(shuffled);
    expect(shuffled[idx.status]).toBe("สถานะ");
  });
  it("throws naming the missing header", () => {
    expect(() => headerIndex(["บริษัท"])).toThrow(/ตำแหน่ง/);
  });
});

describe("rowToApplication", () => {
  const idx = headerIndex(HEADERS);
  it("skips fully blank rows", () => expect(rowToApplication(["", "", " "], idx, 5)).toBeNull());
  it("reads values, converts date serials, keeps row number", () => {
    const row = ["SCG", "AI Intern", "Co-op", 46037, "", "เว็บบริษัท", "Applied", "https://x.test", "note", "abc", "scg.com", 46050.4375];
    const a = rowToApplication(row, idx, 7)!;
    expect(a).toMatchObject({
      id: "abc", rowNumber: 7, company: "SCG", programType: "Co-op", applyClose: "2026-01-15",
      appliedDate: null, status: "Applied", contacts: "scg.com", interviewAt: "2026-01-28T10:30",
    });
  });
  it("accepts ISO date text and ignores an unknown status", () => {
    const row = ["A", "B", "", "2026-02-01", "", "", "weird", "", "", "", "", ""];
    expect(rowToApplication(row, idx, 2)).toMatchObject({ applyClose: "2026-02-01", status: "" });
  });
  it("handles short rows (trailing empty cells omitted by the API)", () => {
    expect(rowToApplication(["A", "B"], idx, 2)).toMatchObject({ company: "A", id: "", interviewAt: null });
  });
});

describe("formula injection guard", () => {
  const idx = headerIndex(HEADERS);
  it("prefixes text starting with = + - @ so Sheets stores it as text", () => {
    const row = applicationToRow({ notes: '=IMPORTXML("http://evil","//a")', company: "+Plus", position: "@home", contacts: "-x" }, idx, HEADERS.length);
    expect(row[idx.notes]).toBe(`'=IMPORTXML("http://evil","//a")`);
    expect(row[idx.company]).toBe("'+Plus");
    expect(row[idx.position]).toBe("'@home");
    expect(row[idx.contacts]).toBe("'-x");
  });
  it("leaves dates and normal text alone", () => {
    const row = applicationToRow({ applyClose: "2026-01-15", company: "SCG" }, idx, HEADERS.length);
    expect(row[idx.applyClose]).toBe("2026-01-15");
    expect(row[idx.company]).toBe("SCG");
  });
  it("cellsFor applies the same guard", () => {
    expect(cellsFor({ notes: "=1+1" }, idx)).toEqual([{ col: idx.notes, value: "'=1+1" }]);
  });
});

describe("applicationToRow", () => {
  const idx = headerIndex(HEADERS);
  it("places values in their columns and formats dates for USER_ENTERED", () => {
    const row = applicationToRow(
      { id: "x1", company: "SCG", position: "AI", programType: "Co-op", applyClose: "2026-01-15", status: "ยังไม่สมัคร", interviewAt: "2026-01-28T10:30" },
      idx,
      HEADERS.length,
    );
    expect(row).toHaveLength(12);
    expect(row[idx.company]).toBe("SCG");
    expect(row[idx.applyClose]).toBe("2026-01-15");
    expect(row[idx.interviewAt]).toBe("2026-01-28 10:30");
    expect(row[idx.id]).toBe("x1");
    expect(row[idx.notes]).toBe("");
  });
});
