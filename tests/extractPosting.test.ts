import { describe, expect, it } from "vitest";
import { extractPosting } from "@/lib/extract/extractPosting";
import { buildPrompt, PROMPT_VERSION } from "@/lib/extract/prompt";
import { validPosting } from "./fixtures";

const today = "2026-11-28";
const gen = (obj: unknown) => async () => JSON.stringify(obj);

describe("extractPosting", () => {
  it("returns data on valid JSON", async () => {
    const r = await extractPosting("posting", gen(validPosting), today);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.company).toBe("SCG");
      expect(r.promptVersion).toBe(PROMPT_VERSION);
    }
  });

  it("AI left the closing date empty but the posting has a month-only application period → filled and flagged", async () => {
    const text = "1. Application Period\nBatch 1: November - December\nBatch 2: July\n2. Interview\nBatch 1: February";
    const r = await extractPosting(text, gen({ ...validPosting, applyOpen: null, applyClose: null, uncertainFields: [] }), today);
    expect(r.ok && r.data).toMatchObject({ applyOpen: "2026-11-01", applyClose: "2026-12-31" });
    expect(r.ok && r.data.uncertainFields).toEqual(expect.arrayContaining(["applyOpen", "applyClose"]));
  });

  it("an AI closing date is never overridden by the safety net", async () => {
    const text = "Application Period: November - December";
    const r = await extractPosting(text, gen({ ...validPosting, applyClose: "2026-12-15" }), today);
    expect(r.ok && r.data.applyClose).toBe("2026-12-15");
  });

  it("converts a Buddhist-era date", async () => {
    const r = await extractPosting("x", gen({ ...validPosting, applyClose: "2569-01-15" }), today);
    expect(r.ok && r.data.applyClose).toBe("2026-01-15");
  });

  it("nulls a malformed date and marks it uncertain", async () => {
    const r = await extractPosting("x", gen({ ...validPosting, applyClose: "15 Jan", uncertainFields: [] }), today);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.applyClose).toBeNull();
      expect(r.data.uncertainFields).toContain("applyClose");
    }
  });

  it("non-JSON → invalid_response", async () => {
    const r = await extractPosting("x", async () => "not json", today);
    expect(r).toMatchObject({ ok: false, error: "invalid_response" });
  });

  it("schema mismatch → invalid_response", async () => {
    const r = await extractPosting("x", gen({ ...validPosting, programType: "Intern" }), today);
    expect(r).toMatchObject({ ok: false, error: "invalid_response" });
  });

  it("HTTP 429 → quota", async () => {
    const r = await extractPosting("x", async () => { throw Object.assign(new Error("q"), { status: 429 }); }, today);
    expect(r).toMatchObject({ ok: false, error: "quota" });
  });

  it("HTTP 503 → busy", async () => {
    const r = await extractPosting("x", async () => { throw Object.assign(new Error("overloaded"), { status: 503 }); }, today);
    expect(r).toMatchObject({ ok: false, error: "busy" });
  });

  it("passes page context into the prompt", async () => {
    let seen = "";
    await extractPosting("x", async (p) => { seen = p; return JSON.stringify(validPosting); }, today, { url: "https://a.test/coop", title: "T" });
    expect(seen).toContain("https://a.test/coop");
  });

  it("sends an image with a prompt that points at it", async () => {
    let seenPrompt = "";
    let seenImage: unknown;
    const img = { mimeType: "image/png", data: "QUJD" };
    await extractPosting("", async (p, image) => ((seenPrompt = p), (seenImage = image), JSON.stringify(validPosting)), today, {}, img);
    expect(seenImage).toEqual(img);
    expect(seenPrompt).toContain("attached image");
  });

  it("text + image: the prompt keeps the text and asks to read the image too", async () => {
    let seenPrompt = "";
    let seenImage: unknown;
    const img = { mimeType: "image/jpeg", data: "QUJD" };
    await extractPosting("SCB TechX internship 2027", async (p, image) => ((seenPrompt = p), (seenImage = image), JSON.stringify(validPosting)), today, {}, img);
    expect(seenImage).toEqual(img);
    expect(seenPrompt).toContain("SCB TechX internship 2027");
    expect(seenPrompt).toContain("also has the attached image");
  });

  it("other errors → ai_error", async () => {
    const r = await extractPosting("x", async () => { throw new Error("boom"); }, today);
    expect(r).toMatchObject({ ok: false, error: "ai_error" });
  });
});

describe("buildPrompt", () => {
  it("states the no-guess rules and includes the posting and today's date", () => {
    const p = buildPrompt("POSTING-TEXT", today);
    expect(p).toContain("POSTING-TEXT");
    expect(p).toContain(today);
    expect(p).toMatch(/null/);
    expect(p).toMatch(/uncertainFields/);
    expect(p).toMatch(/พ\.ศ\./);
  });

  it("includes the page URL and title as hints when given", () => {
    const p = buildPrompt("x", today, { url: "https://career.scg.com/en/internship/co-operative-education-program", title: "SCG Career" });
    expect(p).toContain("co-operative-education-program");
    expect(p).toContain("SCG Career");
    expect(p).toMatch(/URL/);
  });

  it("a program name is not a position: leave position null so the user fills it in", () => {
    const p = buildPrompt("x", today);
    expect(p).toContain("A program name (e.g. \"Co-operative Education Program\") is NOT a position");
    expect(p).not.toContain("may be used as the position");
    expect(PROMPT_VERSION).toBe("v8");
  });

  it("several positions in one posting: position null, list them in notes; QR codes are not read", () => {
    const p = buildPrompt("x", today);
    expect(p).toContain("lists SEVERAL positions");
    expect(p).toContain("QR code");
  });

  it("explains application period vs internship period", () => {
    const p = buildPrompt("x", today);
    expect(p).toMatch(/Application Period/i);
    expect(p).toMatch(/period.*internship/i);
  });

  it("gives worked examples: BE year converts; year-less dates and month ranges use the next upcoming date (flagged)", () => {
    const p = buildPrompt("x", today);
    expect(p).toContain('"15 ม.ค. 2570" → "2027-01-15"');
    expect(p).toContain('"15 ม.ค." → "2027-01-15"');
    expect(p).toContain('"November - December" → applyClose "2026-12-31"');
    expect(p).toMatch(/uncertainFields/);
  });

  it("year-less examples are computed from today, not hard-coded", () => {
    const p = buildPrompt("x", "2027-03-10");
    expect(p).toContain('"15 ม.ค." → "2028-01-15"');
    expect(p).toContain('"November - December" → applyClose "2027-12-31"');
  });
});
