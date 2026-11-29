// Reads and validates environment variables (secrets and config) in one place.
// If something is missing, the app fails early with a clear message listing the names.
import { z } from "zod";

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
  SPREADSHEET_ID: z.string().min(1),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().min(1),
  GOOGLE_SERVICE_ACCOUNT_KEY: z.string().min(1),
  AUTH_SECRET: z.string().min(1),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  ALLOWED_EMAIL: z.string().min(1),
});

export type Env = z.infer<typeof EnvSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const missing = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${missing}`);
  }
  const env = result.data;
  // Private keys pasted into .env / Vercel usually have "\n" written literally.
  return { ...env, GOOGLE_SERVICE_ACCOUNT_KEY: env.GOOGLE_SERVICE_ACCOUNT_KEY.replace(/\\n/g, "\n") };
}

export function getEnv(): Env {
  return parseEnv(process.env);
}

/** Validates only the variables a feature needs (so e.g. Sheets works before login is configured). */
export function pickEnv<K extends keyof Env>(keys: readonly K[], source: Record<string, string | undefined> = process.env): Pick<Env, K> {
  const missing = keys.filter((k) => !source[k]?.trim());
  if (missing.length) throw new Error(`Missing or invalid environment variables: ${missing.join(", ")}`);
  const out = {} as Pick<Env, K>;
  for (const k of keys) {
    const v = source[k]!.trim();
    out[k] = (k === "GOOGLE_SERVICE_ACCOUNT_KEY" ? v.replace(/\\n/g, "\n") : v) as Env[K];
  }
  return out;
}
