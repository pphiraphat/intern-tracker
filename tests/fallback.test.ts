import { describe, expect, it } from "vitest";
import { withRetryAndFallback } from "@/lib/extract/fallback";

const busy = () => Object.assign(new Error("busy"), { status: 503 });
const noSleep = async () => {};

describe("withRetryAndFallback", () => {
  it("returns the first model's answer when it works", async () => {
    const g = withRetryAndFallback([{ model: "a", generate: async () => "A" }, { model: "b", generate: async () => "B" }], noSleep);
    expect(await g("p")).toEqual({ text: "A", model: "a" });
  });

  it("retries once on 503 before falling back", async () => {
    let calls = 0;
    const g = withRetryAndFallback([{ model: "a", generate: async () => { if (calls++ === 0) throw busy(); return "A2"; } }], noSleep);
    expect(await g("p")).toEqual({ text: "A2", model: "a" });
    expect(calls).toBe(2);
  });

  it("falls back to the next model when the first stays busy", async () => {
    const g = withRetryAndFallback([{ model: "a", generate: async () => { throw busy(); } }, { model: "b", generate: async () => "B" }], noSleep);
    expect(await g("p")).toEqual({ text: "B", model: "b" });
  });

  it("treats a timeout as transient and falls back", async () => {
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    const g = withRetryAndFallback([{ model: "a", generate: async () => { throw timeout; } }, { model: "b", generate: async () => "B" }], noSleep);
    expect(await g("p")).toEqual({ text: "B", model: "b" });
  });

  it("a timeout is not retried on the same model (keeps the worst case inside the 60 s function limit)", async () => {
    const timeout = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    let aCalls = 0;
    const g = withRetryAndFallback([{ model: "a", generate: async () => { aCalls++; throw timeout; } }, { model: "b", generate: async () => "B" }], noSleep);
    expect(await g("p")).toEqual({ text: "B", model: "b" });
    expect(aCalls).toBe(1);
  });

  it("worst case = one timed-out call per model, well under the route's maxDuration", async () => {
    const { GEMINI_TIMEOUT_MS } = await import("@/lib/extract/gemini");
    expect(GEMINI_TIMEOUT_MS * 2 + 1500).toBeLessThan(60_000);
  });

  it("does not retry or fall back on non-transient errors", async () => {
    let bCalled = false;
    const g = withRetryAndFallback([{ model: "a", generate: async () => { throw Object.assign(new Error("bad"), { status: 400 }); } }, { model: "b", generate: async () => { bCalled = true; return "B"; } }], noSleep);
    await expect(g("p")).rejects.toMatchObject({ status: 400 });
    expect(bCalled).toBe(false);
  });

  it("rethrows the last error when every model is busy", async () => {
    const g = withRetryAndFallback([{ model: "a", generate: async () => { throw busy(); } }], noSleep);
    await expect(g("p")).rejects.toMatchObject({ status: 503 });
  });
  it("passes the image to each model", async () => {
    const seen: unknown[] = [];
    const img = { mimeType: "image/jpeg", data: "eA==" };
    const g = withRetryAndFallback([{ model: "a", generate: async (_p, image) => (seen.push(image), "A") }], noSleep);
    await g("p", img);
    expect(seen).toEqual([img]);
  });
});
