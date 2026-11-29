import { describe, expect, it } from "vitest";
import { appendApplication, deleteApplication, findByUrl, getApplication, listApplications, updateApplication } from "@/lib/sheets/applications";
import { ADDED_HEADERS, ORIGINAL_HEADERS, SHEET_NAME } from "@/lib/sheets/columns";
import { setupSheet } from "@/lib/sheets/setup";
import { DETAILS_SHEET, EXTRACTIONS_SHEET, getDetails, logExtraction, MAX_CELL_CHARS, saveDetails } from "@/lib/sheets/system";
import { FakeSheets } from "./fakeSheets";
import { validPosting } from "./fixtures";

const HEADERS = [...ORIGINAL_HEADERS, ...ADDED_HEADERS];
const withRows = (...rows: (string | number)[][]) => new FakeSheets({ [SHEET_NAME]: [HEADERS, ...rows] });
const base = { company: "SCG", position: "AI", programType: "Co-op", applyClose: "2026-01-15", appliedDate: null, applyChannel: "เว็บบริษัท", status: "ยังไม่สมัคร" as const, postingUrl: "https://scg.com/jobs/1?utm=x", notes: "", contacts: "scg.com", interviewAt: null };

describe("listApplications", () => {
  it("skips blank rows and assigns ids only to rows missing one", async () => {
    const api = withRows(["A", "x", "", "", "", "", "", "", "", "keep-me"], ["", ""], ["B", "y"]);
    const apps = await listApplications(api);
    expect(apps.map((a) => a.company)).toEqual(["A", "B"]);
    expect(apps[0].id).toBe("keep-me");
    expect(apps[1].id).toMatch(/[0-9a-f-]{36}/);
    const rows = await api.getValues(SHEET_NAME);
    expect(rows[3][9]).toBe(apps[1].id); // written back to the sheet
  });
});

describe("appendApplication / getApplication / findByUrl", () => {
  it("appends in the right columns with a new id and reads it back", async () => {
    const api = withRows();
    const saved = await appendApplication(api, base);
    const rows = await api.getValues(SHEET_NAME);
    expect(rows[1][0]).toBe("SCG");
    expect(rows[1][3]).toBe("2026-01-15");
    expect(rows[1][9]).toBe(saved.id);
    expect((await getApplication(api, saved.id))?.company).toBe("SCG");
  });

  it("findByUrl ignores query string, hash, trailing slash and case of host", async () => {
    const api = withRows();
    await appendApplication(api, base);
    expect(await findByUrl(api, "https://SCG.com/jobs/1/#apply")).not.toBeNull();
    expect(await findByUrl(api, "https://scg.com/jobs/2")).toBeNull();
  });
});

describe("updateApplication", () => {
  it("writes only the patched cells", async () => {
    const api = withRows(["A", "x", "Summer", "", "", "", "ยังไม่สมัคร", "", "keep note", "id-1"]);
    const updated = await updateApplication(api, "id-1", { status: "Applied", appliedDate: "2026-11-28" });
    expect(updated.status).toBe("Applied");
    const row = (await api.getValues(SHEET_NAME))[1];
    expect(row[6]).toBe("Applied");
    expect(row[4]).toBe("2026-11-28");
    expect(row[8]).toBe("keep note");
  });
  it("throws for an unknown id", async () => {
    await expect(updateApplication(withRows(), "nope", { status: "Applied" })).rejects.toThrow(/not found/);
  });
});

describe("deleteApplication", () => {
  it("removes only that row and keeps the others in place", async () => {
    const api = withRows(["A", "x", "", "", "", "", "", "", "", "id-a"], ["B", "y", "", "", "", "", "", "", "", "id-b"], ["C", "z", "", "", "", "", "", "", "", "id-c"]);
    await deleteApplication(api, "id-b");
    const apps = await listApplications(api);
    expect(apps.map((a) => a.id)).toEqual(["id-a", "id-c"]);
  });
  it("throws for an unknown id", async () => {
    await expect(deleteApplication(withRows(), "nope")).rejects.toThrow(/not found/);
  });
});

describe("system sheets", () => {
  it("saves and reads details JSON", async () => {
    const api = new FakeSheets({ [DETAILS_SHEET]: [["id", "json"]] });
    await saveDetails(api, "id-1", validPosting);
    expect(await getDetails(api, "id-1")).toEqual(validPosting);
    expect(await getDetails(api, "other")).toBeNull();
  });
  it("truncates long source text in the extraction log", async () => {
    const api = new FakeSheets({ [EXTRACTIONS_SHEET]: [["id"]] });
    await logExtraction(api, { id: "1", sourceType: "text", sourceText: "ก".repeat(MAX_CELL_CHARS + 500), aiJson: "{}", finalJson: "{}", model: "m", promptVersion: "v1" });
    const row = (await api.getValues(EXTRACTIONS_SHEET))[1];
    expect(String(row[3]).length).toBe(MAX_CELL_CHARS);
  });
});

describe("setupSheet", () => {
  it("adds missing headers and system tabs, second run is a no-op", async () => {
    const api = new FakeSheets({ [SHEET_NAME]: [[...ORIGINAL_HEADERS]] });
    const first = await setupSheet(api);
    expect(first.length).toBeGreaterThan(0);
    expect((await api.getValues(SHEET_NAME))[0]).toEqual(HEADERS);
    const tabs = await api.listTabs();
    expect(tabs).toEqual(expect.arrayContaining([{ title: DETAILS_SHEET, hidden: true }, { title: EXTRACTIONS_SHEET, hidden: true }]));
    expect(await setupSheet(api)).toEqual([]);
  });

  it("a brand-new spreadsheet (no main tab) gets the tab and every header", async () => {
    const api = new FakeSheets({});
    const actions = await setupSheet(api);
    expect(actions[0]).toMatch(/created tab Intern Tracker/);
    expect((await api.getValues(SHEET_NAME))[0]).toEqual(HEADERS);
    expect(await setupSheet(api)).toEqual([]);
  });

  it("an existing but empty main tab gets the headers", async () => {
    const api = new FakeSheets({ [SHEET_NAME]: [] });
    await setupSheet(api);
    expect((await api.getValues(SHEET_NAME))[0]).toEqual(HEADERS);
  });

  it("a main tab that has other headers but misses some of ours is not touched (could be the wrong sheet)", async () => {
    const api = new FakeSheets({ [SHEET_NAME]: [["Name", "Notes"]] });
    await expect(setupSheet(api)).rejects.toThrow(/missing original column/);
  });
});
