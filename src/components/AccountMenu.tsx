"use client";
// Desktop account button: the Google profile photo in a circle (first letter of the email if there is no photo).
// Opens a small menu showing the email and "ออกจากระบบ". Closes on Escape or clicking outside.
import { useEffect, useId, useRef, useState } from "react";
import { logout } from "@/app/actions";
import { Avatar, useAccount } from "./account";

export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const account = useAccount();
  const { email } = account;
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={email ? `บัญชี ${email}` : "บัญชี"}
        className="flex size-11 items-center justify-center overflow-hidden rounded-full border border-line bg-page text-sm font-semibold hover:border-ink"
      >
        <Avatar account={account} />
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-[52px] z-20 flex w-64 flex-col gap-1 rounded-[20px] border border-line bg-page p-2 shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
          <div className="px-3 py-2">
            <p className="text-xs text-muted">เข้าสู่ระบบด้วย</p>
            <p className="truncate text-sm font-medium" title={email ?? undefined}>
              {email ?? "—"}
            </p>
          </div>
          <form action={logout}>
            <button type="submit" className="flex min-h-11 w-full items-center gap-2.5 rounded-[14px] px-3 text-sm hover:bg-surface">
              <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" />
              </svg>
              ออกจากระบบ
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
