import { describe, expect, it } from "vitest";
import { handleGmailIngest } from "@/lib/api/gmailIngest";
import type { CalendarApi } from "@/lib/calendar/api";
import { listApplications } from "@/lib/sheets/applications";
import { ADDED_HEADERS, ORIGINAL_HEADERS, SHEET_NAME } from "@/lib/sheets/columns";
import { listNewUpdates, setUpdateState } from "@/lib/sheets/updates";
import { FakeSheets } from "./fakeSheets";

const SECRET = "s3cret-value-that-is-long-enough";
const HEADERS = [...ORIGINAL_HEADERS, ...ADDED_HEADERS];
const row = (v: Record<string, string>) => HEADERS.map((h) => v[h] ?? "");
const sheet = () =>
  new FakeSheets({
    [SHEET_NAME]: [
      HEADERS,
      row({ บริษัท: "SCG", ตำแหน่ง: "Data Analyst", สถานะ: "Applied", id: "scg-id", อีเมลติดต่อ: "scg.com" }),
      row({ บริษัท: "Agoda", สถานะ: "ยังไม่สมัคร", id: "agoda-id" }),
    ],
  });
const msg = (o: object) => ({ id: "m1", threadId: "t1", from: "HR <hr@scg.com>", subject: "Interview", date: "2026-11-29T03:00:00Z", body: "…", ...o });
const ai = (o: object) => async () => JSON.stringify({ category: "interview", confident: true, interviewAt: "2027-01-10T13:30", reason: "เชิญสัมภาษณ์ 10 ม.ค.", ...o });
const deps = (sheets: FakeSheets, generate: () => Promise<string>, calendar: { api: CalendarApi; appUrl: null } | null = null) => ({
  secret: SECRET, sheets, generate, todayIso: "2026-11-29", calendar,
});

describe("handleGmailIngest", () => {
  it("wrong secret → 401; bad body → 400", async () => {
    expect((await handleGmailIngest("x", { messages: [] }, deps(sheet(), ai({})))).status).toBe(401);
    expect((await handleGmailIngest(SECRET, { messages: "no" }, deps(sheet(), ai({})))).status).toBe(400);
  });

  it("confident interview email → status, interview date, note updated; shown in the card; calendar synced", async () => {
    const sheets = sheet();
    const upserts: string[] = [];
    const cal: CalendarApi = { upsert: async (id) => void upserts.push(id), remove: async () => {} };
    const r = await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, ai({}), { api: cal, appUrl: null }));
    expect(r).toMatchObject({ status: 200, body: { received: 1, matched: 1, updated: 1, review: 0 } });

    const scg = (await listApplications(sheets)).find((a) => a.id === "scg-id")!;
    expect(scg).toMatchObject({ status: "Interviewed", interviewAt: "2027-01-10T13:30" });
    expect(scg.notes).toContain("[Gmail 29/11] เชิญสัมภาษณ์ 10 ม.ค.");
    expect(upserts.some((id) => id.startsWith("its"))).toBe(true);

    const items = await listNewUpdates(sheets);
    expect(items).toEqual([
      { id: expect.any(String), company: "SCG", status: "Interviewed", appId: "scg-id", meta: "เชิญสัมภาษณ์ 10 ม.ค.", gmailUrl: "https://mail.google.com/mail/u/0/#all/m1" },
    ]);
  });

  it("the same message sent twice is processed once", async () => {
    const sheets = sheet();
    let calls = 0;
    const gen = async () => (calls++, ai({})());
    await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, gen));
    const r = await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, gen));
    expect(calls).toBe(1);
    expect(r.body).toMatchObject({ matched: 0 });
  });

  it("emails that match no application never reach Gemini", async () => {
    let calls = 0;
    const r = await handleGmailIngest(SECRET, { messages: [msg({ from: "promo@shop.com", subject: "Sale" })] }, deps(sheet(), async () => (calls++, "{}")));
    expect(calls).toBe(0);
    expect(r.body).toMatchObject({ received: 1, matched: 0 });
  });

  it("unclear email → review item (no status change); unrelated → hidden", async () => {
    const sheets = sheet();
    await handleGmailIngest(SECRET, { messages: [msg({ id: "m2" })] }, deps(sheets, ai({ category: "other", reason: "ขอเอกสารเพิ่ม" })));
    await handleGmailIngest(SECRET, { messages: [msg({ id: "m3" })] }, deps(sheets, ai({ category: "unrelated", reason: "newsletter" })));
    expect((await listApplications(sheets)).find((a) => a.id === "scg-id")!.status).toBe("Applied");
    const items = await listNewUpdates(sheets);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: null, meta: expect.stringContaining("ขอเอกสารเพิ่ม") });
  });

  it("a match by company name only never changes the status — it is shown for review", async () => {
    const sheets = sheet();
    const r = await handleGmailIngest(SECRET, { messages: [msg({ from: "news@media.com", subject: "SCG rejected the plan" })] }, deps(sheets, ai({ category: "rejected" })));
    expect(r.body).toMatchObject({ matched: 1, updated: 0, review: 1 });
    expect((await listApplications(sheets)).find((a) => a.id === "scg-id")!.status).toBe("Applied");
    expect((await listNewUpdates(sheets))[0]).toMatchObject({ status: null, meta: expect.stringContaining("ชื่อบริษัท") });
  });

  it("notes never grow past the Sheets cell limit (newest lines kept)", async () => {
    const sheets = sheet();
    const { updateApplication } = await import("@/lib/sheets/applications");
    await updateApplication(sheets, "scg-id", { notes: "x".repeat(44_990) });
    await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, ai({})));
    const notes = (await listApplications(sheets)).find((a) => a.id === "scg-id")!.notes;
    expect(notes.length).toBeLessThanOrEqual(45_000);
    expect(notes.endsWith("เชิญสัมภาษณ์ 10 ม.ค.")).toBe(true);
  });

  it("acknowledged items leave the card, and can be brought back (undo)", async () => {
    const sheets = sheet();
    await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, ai({})));
    const [item] = await listNewUpdates(sheets);
    await setUpdateState(sheets, [item.id], "seen");
    expect(await listNewUpdates(sheets)).toEqual([]);
    await setUpdateState(sheets, [item.id], "new");
    expect(await listNewUpdates(sheets)).toHaveLength(1);
  });

  it("Gemini failure → 502 and the message is not marked done (retried next run)", async () => {
    const sheets = sheet();
    const r = await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, async () => "garbage"));
    expect(r.status).toBe(502);
    const again = await handleGmailIngest(SECRET, { messages: [msg({})] }, deps(sheets, ai({})));
    expect(again.body).toMatchObject({ updated: 1 });
  });
});
