// Login with Google (Auth.js v5). Only the one address in ALLOWED_EMAIL may sign in.
// Sessions are signed cookies (JWT, no database). Env: AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, ALLOWED_EMAIL.
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isAllowedEmail } from "@/lib/access";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  // Refused sign-ins come back to /login?error=AccessDenied, which shows a Thai message.
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  callbacks: {
    signIn({ account, profile }) {
      return account?.provider === "google" && profile?.email_verified === true && isAllowedEmail(profile.email, process.env.ALLOWED_EMAIL);
    },
  },
});

/** Logged in as the allowed account? (Re-checked on every request, so changing ALLOWED_EMAIL locks out old sessions.) */
export async function isLoggedIn(): Promise<boolean> {
  const session = await auth();
  return isAllowedEmail(session?.user?.email, process.env.ALLOWED_EMAIL);
}

/** For API routes: a 401 response when not logged in, otherwise null. */
export async function unauthorized(): Promise<Response | null> {
  return (await isLoggedIn()) ? null : Response.json({ error: "unauthorized", message: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
}
