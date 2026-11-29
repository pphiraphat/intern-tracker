// Top bar. Desktop: Dashboard label, Google Sheets link, "+ เพิ่มประกาศ", account menu (sign out).
// Mobile: account photo + hamburger menu holding the other actions. "back" variant shows a link to the dashboard.
import Link from "next/link";
import { sheetUrl } from "@/lib/sheetUrl";
import { AccountMenu } from "./AccountMenu";
import { IconArrowLeft, IconArrowUpRight, IconPlus, SheetsBadge } from "./icons";
import { Logo } from "./Logo";
import { MobileMenu } from "./MobileMenu";

export function Header({ variant = "dashboard" }: { variant?: "dashboard" | "back" }) {
  const sheetHref = sheetUrl(process.env.SPREADSHEET_ID);

  return (
    <header className="relative z-10 flex items-center justify-between">
      <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label="InternTracker หน้าหลัก">
        <Logo className="size-6 lg:size-7" />
        <span className="text-lg font-medium lg:text-xl" aria-hidden>InternTracker</span>
      </Link>

      {variant === "back" ? (
        <Link href="/" className="-mr-2 flex min-h-11 items-center gap-1.5 px-2 text-sm text-muted hover:text-ink">
          <IconArrowLeft /> กลับ Dashboard
        </Link>
      ) : (
        <>
          <nav className="hidden items-center gap-6 lg:flex">
            <span className="text-sm font-medium">Dashboard</span>
            {sheetHref ? (
              <a href={sheetHref} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 text-sm text-muted hover:text-ink">
                <SheetsBadge className="size-5 text-[11px]" /> Google Sheets <IconArrowUpRight />
              </a>
            ) : (
              <span className="flex items-center gap-2 text-sm text-muted" title="ตั้งค่า SPREADSHEET_ID ใน .env.local">
                <SheetsBadge className="size-5 text-[11px] opacity-50" /> ยังไม่ได้เชื่อม Sheets
              </span>
            )}
            <Link href="/add" className="flex min-h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-sm font-medium text-white">
              <IconPlus className="size-4" /> เพิ่มประกาศ
            </Link>
            <AccountMenu />
          </nav>
          <div className="flex items-center gap-2 lg:hidden">
            <AccountMenu />
            <MobileMenu sheetHref={sheetHref} />
          </div>
        </>
      )}
    </header>
  );
}
