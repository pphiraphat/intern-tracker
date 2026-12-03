import { describe, expect, it } from "vitest";
import { handleCreate, handleDelete, handleExtract, handleGet, handleList, handlePatch, MAX_IMAGE_BASE64 } from "@/lib/api/handlers";
import type { ExtractResult } from "@/lib/extract/extractPosting";
import type { FetchResult } from "@/lib/fetchPage";
import { ADDED_HEADERS, ORIGINAL_HEADERS, SHEET_NAME } from "@/lib/sheets/columns";
import { DETAILS_SHEET, EXTRACTIONS_SHEET } from "@/lib/sheets/system";
import { FakeSheets } from "./fakeSheets";
import { validPosting } from "./fixtures";

const ok: ExtractResult = { ok: true, data: validPosting, raw: JSON.stringify(validPosting), promptVersion: "v1" };
const longText = "รับสมัครฝึกงาน ".repeat(40);
const extractDeps = (fetchResult: FetchResult, extractResult: ExtractResult = ok) => {
  const calls = { extract: 0 };
  return {
    calls,
    deps: {
      fetchPage: async () => fetchResult,
      extract: async () => {
        calls.extract++;
        return extractResult;
      },
    },
  };
};
const sheet = () =>
  new FakeSheets({
    [SHEET_NAME]: [[...ORIGINAL_HEADERS, ...ADDED_HEADERS]],
    [DETAILS_SHEET]: [["id", "json"]],
    [EXTRACTIONS_SHEET]: [["id"]],
  });
const application = {
  company: "SCG", position: "AI Engineer Intern", programType: "Co-op", applyClose: "2026-01-15", appliedDate: null,
  applyChannel: "เว็บบริษัท", status: "ยังไม่สมัคร", postingUrl: "https://scg.com/jobs/1", notes: "", contacts: "scg.com", interviewAt: null,
};
const createBody = { application, extraction: validPosting, sourceType: "url", sourceText: "text", raw: "{}", promptVersion: "v1" };

describe("handleExtract", () => {
  it("image → passes it to extract (no fetch), sourceType image", async () => {
    let seen: unknown;
    const deps = { fetchPage: async () => { throw new Error("no fetch"); }, extract: async (_t: string, _p: unknown, image?: unknown) => ((seen = image), ok) };
    const r = await handleExtract({ kind: "image", mimeType: "image/png", data: "QUJD" }, deps);
    expect(r.status).toBe(200);
    expect(seen).toEqual({ mimeType: "image/png", data: "QUJD" });
    expect(r.body).toMatchObject({ sourceType: "image", application: { postingUrl: "" } });
  });
  it("image: unsupported type or too large → 400", async () => {
    const { deps, calls } = extractDeps({ ok: true, text: "", title: "" });
    expect((await handleExtract({ kind: "image", mimeType: "application/pdf", data: "QUJD" }, deps)).status).toBe(400);
    expect((await handleExtract({ kind: "image", mimeType: "image/png", data: "A".repeat(MAX_IMAGE_BASE64 + 1) }, deps)).status).toBe(400);
    expect(calls.extract).toBe(0);
  });

  it("text + image (extension post with a poster) → both go to extract, sourceType text", async () => {
    let seen: { text?: string; image?: unknown } = {};
    const deps = { fetchPage: async () => { throw new Error("no fetch"); }, extract: async (text: string, _p: unknown, image?: unknown) => ((seen = { text, image }), ok) };
    const r = await handleExtract({ kind: "text", text: longText, url: "https://facebook.com/x/posts/1", image: { mimeType: "image/jpeg", data: "QUJD" } }, deps);
    expect(r.status).toBe(200);
    expect(seen).toEqual({ text: longText.trim(), image: { mimeType: "image/jpeg", data: "QUJD" } });
    expect(r.body).toMatchObject({ sourceType: "text", application: { postingUrl: "https://facebook.com/x/posts/1" } });
  });
  it("text + a bad image → 400, Gemini not called", async () => {
    const { deps, calls } = extractDeps({ ok: true, text: "", title: "" });
    expect((await handleExtract({ kind: "text", text: longText, image: { mimeType: "image/gif", data: "QUJD" } }, deps)).status).toBe(400);
    expect((await handleExtract({ kind: "text", text: longText, image: { mimeType: "image/png", data: "A".repeat(MAX_IMAGE_BASE64 + 1) } }, deps)).status).toBe(400);
    expect(calls.extract).toBe(0);
  });

  it("url login wall → 422 and Gemini is not called", async () => {
    const { deps, calls } = extractDeps({ ok: false, reason: "login_wall" });
    const r = await handleExtract({ kind: "url", url: "https://linkedin.com/x" }, deps);
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ error: "login_wall" });
    expect(calls.extract).toBe(0);
  });

  it("text → 200 with mapped application starting as ยังไม่สมัคร", async () => {
    const r = await handleExtract({ kind: "text", text: longText }, extractDeps({ ok: true, text: "", title: "" }).deps);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ application: { company: "SCG", status: "ยังไม่สมัคร" }, sourceText: longText.trim() });
  });

  it("text from the Chrome extension carries the page url and title → used as hints and kept as the posting link", async () => {
    let seenPage: unknown;
    const deps = { fetchPage: async () => { throw new Error("no fetch"); }, extract: async (_t: string, page: unknown) => ((seenPage = page), ok) };
    const r = await handleExtract({ kind: "text", text: longText, url: "https://www.linkedin.com/jobs/view/123", title: "Data Intern | LinkedIn" }, deps);
    expect(r.status).toBe(200);
    expect(seenPage).toEqual({ url: "https://www.linkedin.com/jobs/view/123", title: "Data Intern | LinkedIn" });
    expect(r.body).toMatchObject({ sourceType: "text", application: { postingUrl: "https://www.linkedin.com/jobs/view/123" } });
  });

  it("a non-http page url from the extension is ignored", async () => {
    const r = await handleExtract({ kind: "text", text: longText, url: "javascript:alert(1)" }, extractDeps({ ok: true, text: "", title: "" }).deps);
    expect(r.body).toMatchObject({ application: { postingUrl: "" } });
  });

  it("url ok → uses fetched text and keeps the url", async () => {
    const r = await handleExtract({ kind: "url", url: "https://scg.com/jobs/1" }, extractDeps({ ok: true, text: longText, title: "t" }).deps);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ application: { postingUrl: "https://scg.com/jobs/1", contacts: "scg.com" } });
  });

  it("quota → 502 quota", async () => {
    const r = await handleExtract({ kind: "text", text: longText }, extractDeps({ ok: true, text: "", title: "" }, { ok: false, error: "quota", message: "q" }).deps);
    expect(r.status).toBe(502);
    expect(r.body).toMatchObject({ error: "quota" });
  });

  it("empty or huge text → 400", async () => {
    const { deps } = extractDeps({ ok: true, text: "", title: "" });
    expect((await handleExtract({ kind: "text", text: "  " }, deps)).status).toBe(400);
    expect((await handleExtract({ kind: "text", text: "x".repeat(50_001) }, deps)).status).toBe(400);
  });
});

describe("handleCreate", () => {
  it("saves row, details and extraction log → 201", async () => {
    const api = sheet();
    const r = await handleCreate(createBody, { api, model: "m" });
    expect(r.status).toBe(201);
    expect((await api.getValues(SHEET_NAME))).toHaveLength(2);
    expect((await api.getValues(DETAILS_SHEET))).toHaveLength(2);
    const log = (await api.getValues(EXTRACTIONS_SHEET))[1];
    expect(log[6]).toBe("m");
    expect(JSON.parse(String(log[5]))).toMatchObject({ company: "SCG" });
  });

  it("duplicate url → 409, then 201 with confirmDuplicate", async () => {
    const api = sheet();
    await handleCreate(createBody, { api, model: "m" });
    const dup = await handleCreate({ ...createBody, application: { ...application, postingUrl: "https://scg.com/jobs/1/?ref=x" } }, { api, model: "m" });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({ error: "duplicate", existing: { company: "SCG" } });
    const forced = await handleCreate({ ...createBody, confirmDuplicate: true }, { api, model: "m" });
    expect(forced.status).toBe(201);
  });

  it("invalid status or empty program type → 400", async () => {
    const api = sheet();
    expect((await handleCreate({ ...createBody, application: { ...application, status: "Hired" } }, { api, model: "m" })).status).toBe(400);
    expect((await handleCreate({ ...createBody, application: { ...application, programType: "" } }, { api, model: "m" })).status).toBe(400);
  });
});

describe("handleDelete", () => {
  it("deletes the row → 200, then 404 for the same id", async () => {
    const api = sheet();
    const created = (await handleCreate(createBody, { api, model: "m" })).body as { id: string };
    expect((await handleDelete(created.id, { api })).status).toBe(200);
    expect(((await handleList({ api })).body as unknown[]).length).toBe(0);
    expect((await handleDelete(created.id, { api })).status).toBe(404);
  });
});

describe("patch with details", () => {
  it("updates sheet fields and saves edited details (latest wins)", async () => {
    const api = sheet();
    const created = (await handleCreate(createBody, { api, model: "m" })).body as { id: string };
    const r = await handlePatch(created.id, { position: "Co-op Intern", details: { ...validPosting, period: "May onwards" } }, { api });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ position: "Co-op Intern" });
    expect((await handleGet(created.id, { api })).body).toMatchObject({ details: { period: "May onwards" } });
  });
  it("position is optional: save before choosing a role, clear it later", async () => {
    const api = sheet();
    const r = await handleCreate({ ...createBody, application: { ...application, position: "" } }, { api, model: "m" });
    expect(r.status).toBe(201);
    const id = (r.body as { id: string }).id;
    expect((await handlePatch(id, { position: "  " }, { api })).body).toMatchObject({ position: "" });
  });
  it("company is still required", async () => {
    const api = sheet();
    expect((await handleCreate({ ...createBody, application: { ...application, company: " " } }, { api, model: "m" })).status).toBe(400);
  });
  it("rejects malformed details", async () => {
    const api = sheet();
    const created = (await handleCreate(createBody, { api, model: "m" })).body as { id: string };
    expect((await handlePatch(created.id, { details: { period: 5 } }, { api })).status).toBe(400);
  });
});

describe("list / get / patch", () => {
  it("lists, gets with details, patches, and 404s unknown ids", async () => {
    const api = sheet();
    const created = (await handleCreate(createBody, { api, model: "m" })).body as { id: string };
    expect(((await handleList({ api })).body as unknown[]).length).toBe(1);
    expect((await handleGet(created.id, { api })).body).toMatchObject({ application: { company: "SCG" }, details: { company: "SCG" } });
    const patched = await handlePatch(created.id, { status: "Applied", appliedDate: "2026-11-28", id: "hijack" }, { api });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ id: created.id, status: "Applied" });
    expect((await handleGet("nope", { api })).status).toBe(404);
    expect((await handlePatch("nope", { status: "Applied" }, { api })).status).toBe(404);
    expect((await handlePatch(created.id, { status: "Hired" }, { api })).status).toBe(400);
  });
});

describe("calendar sync", () => {
  class FakeCal {
    events = new Map<string, unknown>();
    fail = false;
    async upsert(id: string, e: unknown) {
      if (this.fail) throw new Error("calendar down");
      this.events.set(id, e);
    }
    async remove(id: string) {
      if (this.fail) throw new Error("calendar down");
      this.events.delete(id);
    }
  }
  const calDeps = (cal: FakeCal) => ({ api: cal, appUrl: "https://app.test" });

  it("create adds the deadline event; marking applied removes it; delete removes everything", async () => {
    const api = sheet();
    const cal = new FakeCal();
    const created = (await handleCreate(createBody, { api, model: "m", calendar: calDeps(cal) })).body as { id: string };
    expect([...cal.events.keys()]).toEqual([`itc${created.id.replace(/-/g, "")}`]);

    await handlePatch(created.id, { status: "Applied", interviewAt: "2027-01-10T10:00" }, { api, calendar: calDeps(cal) });
    expect([...cal.events.keys()]).toEqual([`its${created.id.replace(/-/g, "")}`]);

    await handleDelete(created.id, { api, calendar: calDeps(cal) });
    expect(cal.events.size).toBe(0);
  });

  it("a calendar failure never blocks saving; the response says so", async () => {
    const api = sheet();
    const cal = new FakeCal();
    cal.fail = true;
    const r = await handleCreate(createBody, { api, model: "m", calendar: calDeps(cal) });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ calendar: "failed" });
    expect(((await handleList({ api })).body as unknown[]).length).toBe(1);
  });

  it("no calendar configured → works as before", async () => {
    const r = await handleCreate(createBody, { api: sheet(), model: "m", calendar: null });
    expect(r.status).toBe(201);
    expect(r.body).not.toHaveProperty("calendar");
  });
});
