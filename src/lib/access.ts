// Who may use the app, and what happens to a request that is not logged in.
// Kept free of Next.js/Auth.js so it can be unit-tested.

/** True only when `email` matches the single allowed address (case-insensitive, trimmed). */
export function isAllowedEmail(email: string | null | undefined, allowed: string | null | undefined): boolean {
  const a = email?.trim().toLowerCase();
  const b = allowed?.trim().toLowerCase();
  return !!a && !!b && a === b;
}

/**
 * Paths that skip the login check: the public explainer (/how-it-works, no data), the login page, Auth.js's own endpoints (sign-in, callback, sign-out),
 * and the two webhooks the Sheet's Apps Script calls (calendar sync, Gmail ingest), which use a shared secret
 * instead of a login (each route rejects any request without that secret).
 */
const PUBLIC = [/^\/how-it-works$/, /^\/login$/, /^\/api\/auth(\/|$)/, /^\/api\/calendar\/sync$/, /^\/api\/gmail\/ingest$/];

export type Access = "allow" | "login" | "401";

/** allow → continue; login → redirect a page request to /login; 401 → JSON error for API calls. */
export function accessFor(pathname: string, loggedIn: boolean): Access {
  if (loggedIn || PUBLIC.some((re) => re.test(pathname))) return "allow";
  return pathname === "/api" || pathname.startsWith("/api/") ? "401" : "login";
}

/** Only same-site relative paths are allowed as the post-login destination (no open redirect). */
export function safeCallbackPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}
