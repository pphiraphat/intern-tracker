// Gemini's free tier is sometimes overloaded (HTTP 503) or briefly rate-limited (429).
// Try each model in order: one retry after a short pause (none after a timeout), then move to the next model.
// Other errors (bad request, auth) are not retried.
import type { Generate, ImageInput } from "./extractPosting";

export type ModelGenerate = { model: string; generate: Generate };

const TRANSIENT = new Set([429, 500, 503]);
// our per-call time limit (GEMINI_TIMEOUT_MS) surfaces as an abort/timeout error with no HTTP status
const isTimeout = (e: unknown) => {
  const err = e as { name?: string; message?: string };
  return err?.name === "TimeoutError" || err?.name === "AbortError" || /timed? ?out|aborted/i.test(err?.message ?? "");
};
const isTransient = (e: unknown) => TRANSIENT.has((e as { status?: number })?.status ?? 0) || isTimeout(e);

export function withRetryAndFallback(
  models: ModelGenerate[],
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  retryDelayMs = 1500,
) {
  return async (prompt: string, image?: ImageInput): Promise<{ text: string; model: string }> => {
    let lastError: unknown;
    for (const { model, generate } of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return { text: await generate(prompt, image), model };
        } catch (e) {
          if (!isTransient(e)) throw e;
          lastError = e;
          // a timed-out model is not retried: two more full waits would overrun the route's time limit
          if (isTimeout(e)) break;
          if (attempt === 0) await sleep(retryDelayMs);
        }
      }
    }
    throw lastError;
  };
}
