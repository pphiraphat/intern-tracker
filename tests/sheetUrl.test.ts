import { describe, expect, it } from "vitest";
import { sheetUrl } from "@/lib/sheetUrl";

describe("sheetUrl", () => {
  it("builds the edit URL from a spreadsheet id", () => {
    expect(sheetUrl("abc123_-XYZ")).toBe("https://docs.google.com/spreadsheets/d/abc123_-XYZ/edit");
  });
  it("returns null when the id is missing or blank", () => {
    expect(sheetUrl(undefined)).toBeNull();
    expect(sheetUrl("  ")).toBeNull();
  });
  it("rejects ids with characters a real id never has", () => {
    expect(sheetUrl("../evil?x=1")).toBeNull();
  });
});
