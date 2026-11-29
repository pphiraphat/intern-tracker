import { describe, expect, it } from "vitest";
import { GEMINI_TIMEOUT_MS, makeGeminiGenerate } from "@/lib/extract/gemini";

describe("makeGeminiGenerate", () => {
  it("disables the SDK's own retries and sets a timeout (our fallback handles retries)", async () => {
    let seen: { model?: string; config?: Record<string, unknown> } = {};
    const fakeClient = {
      models: {
        generateContent: async (req: { model: string; config: Record<string, unknown> }) => {
          seen = req;
          return { text: '{"ok":true}' };
        },
      },
    };
    const generate = makeGeminiGenerate("key", "gemini-x", fakeClient);
    expect(await generate("prompt")).toBe('{"ok":true}');
    expect(seen.model).toBe("gemini-x");
    expect(seen.config).toMatchObject({
      responseMimeType: "application/json",
      httpOptions: { timeout: GEMINI_TIMEOUT_MS, retryOptions: { attempts: 1 } },
    });
    expect(GEMINI_TIMEOUT_MS).toBeLessThanOrEqual(30_000);
  });

  it("sends an image as inline data next to the prompt", async () => {
    let contents: unknown;
    const fakeClient = { models: { generateContent: async (req: { contents: unknown }) => ((contents = req.contents), { text: "{}" }) } };
    await makeGeminiGenerate("key", "m", fakeClient)("prompt", { mimeType: "image/png", data: "QUJD" });
    expect(contents).toEqual([{ role: "user", parts: [{ inlineData: { mimeType: "image/png", data: "QUJD" } }, { text: "prompt" }] }]);
  });
});
