// Runs before every page and API request (Next.js 16 "proxy", formerly middleware).
// Not logged in: pages redirect to /login (coming back afterwards), API calls get 401 JSON.
// API routes also check the session themselves (unauthorized() in src/auth.ts), so a gap here is not enough to get in.
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { accessFor, isAllowedEmail } from "@/lib/access";

export default auth((req) => {
  // dev-only screenshot pages with sample data (the pages themselves return 404 outside `next dev`)
  if (process.env.NODE_ENV === "development" && req.nextUrl.pathname.startsWith("/demo")) return NextResponse.next();
  const loggedIn = isAllowedEmail(req.auth?.user?.email, process.env.ALLOWED_EMAIL);
  const access = accessFor(req.nextUrl.pathname, loggedIn);
  if (access === "allow") return NextResponse.next();
  if (access === "401") return NextResponse.json({ error: "unauthorized", message: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
  const login = new URL("/login", req.nextUrl.origin);
  login.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
});

export const config = {
  // everything except Next's static files and the app icon
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
