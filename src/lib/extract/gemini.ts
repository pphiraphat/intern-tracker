// The real Gemini call (server-only). Asks for JSON that matches our schema.
// The SDK's built-in retries are turned OFF: by default it retries a busy (503) model up to 5 times
// with growing waits, which made a request hang for 1–2 minutes. Our own withRetryAndFallback
// (one quick retry, then the fallback model) handles that instead, and each call has a time limit.
import { GoogleGenAI } from "@google/genai";
import { postingJsonSchema } from "../schema";
import type { Generate } from "./extractPosting";

/** Per call. Worst case = one timed-out call per model (2 × 25 s) — inside the routes' 60 s maxDuration. */
export const GEMINI_TIMEOUT_MS = 25_000;

type GenerateClient = {
  models: { generateContent: (req: { model: string; contents: unknown; config: Record<string, unknown> }) => Promise<{ text?: string }> };
};

/** `responseSchema`: the JSON schema Gemini must answer in (defaults to the posting schema). */
export function makeGeminiGenerate(apiKey: string, model: string, client?: GenerateClient, responseSchema: unknown = postingJsonSchema): Generate {
  const ai: GenerateClient = client ?? (new GoogleGenAI({ apiKey }) as unknown as GenerateClient);
  return async (prompt, image) => {
    const res = await ai.models.generateContent({
      model,
      // an image goes first as inline data, then the instructions
      contents: image ? [{ role: "user", parts: [{ inlineData: { mimeType: image.mimeType, data: image.data } }, { text: prompt }] }] : prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: responseSchema,
        temperature: 0,
        httpOptions: { timeout: GEMINI_TIMEOUT_MS, retryOptions: { attempts: 1 } },
      },
    });
    return res.text ?? "";
  };
}
