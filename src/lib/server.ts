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
 * The site's public URL for links in calendar events: APP_URL if set, else Vercel's production domain.
 * Always the same value (not the request's host), so an event written by a save and by the dashboard's
 * background check look identical and are not rewritten back and forth.
 */
export function appBaseUrl(): string | null {
  const explicit = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return vercel ? `https://${vercel}` : null;
}

/** Google Calendar sync, or null when GOOGLE_CALENDAR_ID is not set (the feature is optional). */
export function getCalendar(): { api: GoogleCalendarApi; appUrl: string | null } | null {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
  if (!calendarId) return null;
  const env = pickEnv(["GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY"]);
  return { api: GoogleCalendarApi.fromServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_EMAIL, env.GOOGLE_SERVICE_ACCOUNT_KEY, calendarId), appUrl: appBaseUrl() };
}

/**
 * Gemini with retry + optional fallback model (GEMINI_FALLBACK_MODEL).
 * `modelUsed()` tells which model answered the last call, so it can be logged.
 */
export function getGemini(responseSchema?: unknown) {
  const env = pickEnv(["GEMINI_API_KEY", "GEMINI_MODEL"]);
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim();
  const models = [env.GEMINI_MODEL, ...(fallback && fallback !== env.GEMINI_MODEL ? [fallback] : [])];
  const run = withRetryAndFallback(models.map((model) => ({ model, generate: makeGeminiGenerate(env.GEMINI_API_KEY, model, undefined, responseSchema) })));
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
