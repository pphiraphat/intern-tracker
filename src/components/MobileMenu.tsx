"use client";
// Mobile-only hamburger menu: "+ เพิ่มประกาศ" and a link to the Google Sheet.
// The account (photo, email, sign out) is the AccountMenu next to it in the header.
// Closes on Escape, on tapping outside, and after choosing an item.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { IconMenu, IconPlus, IconX } from "./icons";

const pill = "group flex h-11 items-center rounded-full";
const iconSlot = "flex size-11 shrink-0 items-center justify-center";

/** Label that slides out to the left of the icon. Always visible on touch screens. */
function Label({ children }: { children: React.ReactNode }) {
  return (
    <span
      className={
        "max-w-0 overflow-hidden whitespace-nowrap text-sm font-medium opacity-0 transition-all duration-200 " +
        "group-hover:max-w-56 group-hover:pl-4 group-hover:opacity-100 " +
        "group-focus-visible:max-w-56 group-focus-visible:pl-4 group-focus-visible:opacity-100 " +
        "[@media(hover:none)]:max-w-56 [@media(hover:none)]:pl-4 [@media(hover:none)]:opacity-100"
      }
    >
      {children}
    </span>
  );
}

export function MobileMenu({ sheetHref }: { sheetHref: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panelId = useId();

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

  const close = () => setOpen(false);

  return (
    <div ref={ref} className="relative lg:hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "ปิดเมนู" : "เปิดเมนู"}
        className="flex size-11 items-center justify-center rounded-full border border-line bg-page"
      >
        {open ? <IconX /> : <IconMenu />}
      </button>

      {/*
        Compact dropdown: round 44px buttons under the hamburger.
        With a mouse: hovering (or keyboard focus) grows the pill leftwards to show its label.
        On touch screens (no hover): labels are always shown — no long-press needed.
      */}
      {open && (
        <div id={panelId} className="absolute right-0 top-[52px] z-20 flex flex-col items-end gap-2">
          <Link href="/add" onClick={close} className={`${pill} bg-ink text-white`}>
            <Label>เพิ่มประกาศ</Label>
            <span className={iconSlot}>
              <IconPlus />
            </span>
          </Link>
          {sheetHref ? (
            <a href={sheetHref} target="_blank" rel="noopener noreferrer" onClick={close} className={`${pill} bg-[#1e8e3e] text-white`}>
              <Label>
                เปิด Google Sheets<span className="sr-only"> (แท็บใหม่)</span>
              </Label>
              <span className={`${iconSlot} text-base font-semibold`}>S</span>
            </a>
          ) : (
            <span tabIndex={0} className={`${pill} border border-line bg-[#e6f4ea] text-[#1e8e3e]`}>
              <Label>ยังไม่ได้เชื่อม Google Sheets</Label>
              <span className={`${iconSlot} text-base font-semibold`}>S</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
