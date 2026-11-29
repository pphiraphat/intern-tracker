// Server-only factories that read env vars. Import only from server code (API routes, server components).
import "server-only";
import { GoogleCalendarApi } from "./calendar/api";
import { pickEnv } from "./env";
import { withRetryAndFallback } from "./extract/fallback";
import type { ImageInput } from "./extract/extractPosting";
import { makeGeminiGenerate } from "./extract/gemini";
import { GoogleSheetsApi } from "./sheets/api";

export function getSheetsApi(): GoogleSheetsApi {
  const env = pickEnv(["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY", "SPREADSHEET_ID"]);
  return GoogleSheetsApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, env.SPREADSHEET_ID);
}

/**
 * Google Calendar sync, or null when GOOGLE_CALENDAR_ID is not set (the feature is optional).
 * `appUrl` is this site's origin, used for the edit link in event descriptions.
 */
export function getCalendar(appUrl: string | null): { api: GoogleCalendarApi; appUrl: string | null } | null {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
  if (!calendarId) return null;
  const env = pickEnv(["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY"]);
  return { api: GoogleCalendarApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, calendarId), appUrl };
}

/**
 * Gemini with retry + optional fallback model (GEMINI_FALLBACK_MODEL).
 * `modelUsed()` tells which model answered the last call, so it can be logged.
 */
export function getGemini() {
  const env = pickEnv(["GEMINI_API_KEY", "GEMINI_MODEL"]);
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const models = [env.GEMINI_MODEL, ...(fallback && fallback !== env.GEMINI_MODEL ? [fallback] : [])];
  const run = withRetryAndFallback(models.map((model) => ({ model, generate: makeGeminiGenerate(env.GEMINI_API_KEY, model) })));
  let used = models[0];
  return {
    model: models[0],
    modelUsed: () => used,
    generate: async (prompt: string, image?: ImageInput) => {
      const r = await run(prompt, image);
      used = r.model;
      return r.text;
    },
  };
}
