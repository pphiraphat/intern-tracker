// Login page. Public (see src/lib/access.ts). Signing in goes to Google, then back to where the user was headed.
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isLoggedIn, signIn } from "@/auth";
import { Logo } from "@/components/Logo";
import { safeCallbackPath } from "@/lib/access";

const ERRORS: Record<string, string> = {
  AccessDenied: "บัญชีนี้ไม่มีสิทธิ์เข้าใช้ — ใช้ได้เฉพาะบัญชีเจ้าของระบบ",
  Configuration: "ระบบล็อกอินยังตั้งค่าไม่ครบ (ตรวจ AUTH_* ใน .env.local)",
};

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4">
      <div className="bg-glow" aria-hidden />
      <main className="relative flex w-full max-w-sm flex-col items-center gap-6 rounded-[24px] border border-line bg-surface px-6 py-10 text-center lg:rounded-card">
        <Logo className="size-10" />
        <div>
          <h1 className="text-2xl font-semibold">InternTracker</h1>
          <p className="mt-1 text-sm text-muted">เข้าสู่ระบบเพื่อดูและจัดการใบสมัครฝึกงาน</p>
        </div>
        <Suspense fallback={<div className="h-11 w-full" />}>
          <LoginForm searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const callbackUrl = safeCallbackPath(one(params.callbackUrl));
  if (await isLoggedIn()) redirect(callbackUrl);
  const errorCode = one(params.error);
  const error = errorCode ? (ERRORS[errorCode] ?? "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง") : "";

  return (
    <form
      className="flex w-full flex-col gap-3"
      action={async () => {
        "use server";
        await signIn("google", { redirectTo: callbackUrl });
      }}
    >
      {error && (
        <p role="alert" className="rounded-[14px] border border-st-rejected-fg/40 bg-st-rejected-bg px-4 py-3 text-[13px] font-medium text-st-rejected-fg">
          {error}
        </p>
      )}
      <button type="submit" className="flex min-h-11 items-center justify-center gap-2.5 rounded-full bg-ink px-6 text-sm font-medium text-white">
        <GoogleG /> เข้าสู่ระบบด้วย Google
      </button>
    </form>
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
