import { describe, expect, it } from "vitest";
import { handleResolveUpdate } from "@/lib/api/updates";
import { getApplication } from "@/lib/sheets/applications";
import { ADDED_HEADERS, ORIGINAL_HEADERS, SHEET_NAME } from "@/lib/sheets/columns";
import { listNewUpdates, UPDATES_HEADERS, UPDATES_SHEET } from "@/lib/sheets/updates";
import { FakeSheets } from "./fakeSheets";

const HEADERS = [...ORIGINAL_HEADERS, ...ADDED_HEADERS];
const row = (v: Record<string, string>) => HEADERS.map((h) => v[h] ?? "");
const upd = (v: Record<string, string>) => UPDATES_HEADERS.map((h) => v[h] ?? "");
const sheet = () =>
  new FakeSheets({
    [SHEET_NAME]: [
      HEADERS,
      row({ บริษัท: "Kinnaree Cloud", สถานะ: "ยังไม่สมัคร", id: "k-id", หมายเหตุ: "old note" }),
      row({ บริษัท: "SCG", สถานะ: "Applied", id: "scg-id", วันที่สมัคร: "2026-11-01" }),
    ],
    [UPDATES_SHEET]: [
      UPDATES_HEADERS,
      upd({ id: "u-review", messageId: "m1", appId: "k-id", company: "Kinnaree Cloud", state: "new", status: "", meta: "ขอ transcript เพิ่ม · AI ไม่แน่ใจ", receivedAt: "2026-12-17T20:00:00Z" }),
      upd({ id: "u-done", messageId: "m2", appId: "scg-id", company: "SCG", state: "new", status: "Interviewed", meta: "เชิญสัมภาษณ์" }),
      upd({ id: "u-many", messageId: "m3", appId: "scg-id", company: "SCG / Kinnaree Cloud", state: "new", status: "", meta: "x · ตรงกับหลายใบสมัคร" }),
    ],
  });
const deps = (api: FakeSheets) => ({ api, calendar: null, todayIso: "2026-12-18" });

describe("handleResolveUpdate", () => {
  it("moves the application to the picked status, notes the email, and records the outcome", async () => {
    const api = sheet();
    const r = await handleResolveUpdate({ id: "u-review", status: "Pre-Screening" }, deps(api));
    expect(r).toMatchObject({ status: 200, body: { id: "u-review", status: "Pre-Screening" } });
    const app = await getApplication(api, "k-id");
    expect(app?.status).toBe("Pre-Screening");
    expect(app?.notes).toBe("old note\n[Gmail 18/12] ขอ transcript เพิ่ม"); // Thai date of the email
    expect((await listNewUpdates(api)).find((u) => u.id === "u-review")).toMatchObject({ status: "Pre-Screening", appId: "k-id" });
  });

  it("Applied fills the applied date from the email when it is empty", async () => {
    const api = sheet();
    await handleResolveUpdate({ id: "u-review", status: "Applied" }, deps(api));
    expect((await getApplication(api, "k-id"))?.appliedDate).toBe("2026-12-18");
  });

  it("refuses an email already set, one that matched several applications, a bad status or an unknown id", async () => {
    const api = sheet();
    expect((await handleResolveUpdate({ id: "u-done", status: "Offered" }, deps(api))).status).toBe(409);
    expect((await handleResolveUpdate({ id: "u-many", status: "Offered" }, deps(api))).status).toBe(409);
    expect((await handleResolveUpdate({ id: "u-review", status: "Hired" }, deps(api))).status).toBe(400);
    expect((await handleResolveUpdate({ id: "nope", status: "Offered" }, deps(api))).status).toBe(404);
    expect((await getApplication(api, "scg-id"))?.status).toBe("Applied");
  });

  it("the card gets no app id for an email that matched several applications", async () => {
    const items = await listNewUpdates(sheet());
    expect(items.find((u) => u.id === "u-many")?.appId).toBeNull();
  });
});
