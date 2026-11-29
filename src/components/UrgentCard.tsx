"use client";
// The one black card: not-yet-applied postings closing soon, with big red/orange day counts.
// Desktop: the list scrolls inside the card. Mobile: shows 3, then a "ดูทั้งหมด" button (no nested scrolling).
import { useState } from "react";
import { formatThaiDate } from "@/lib/dates";
import type { UrgentItem } from "@/lib/dashboard";

const NUMBER_COLOR = { red: "text-urgent-red", orange: "text-urgent-orange", normal: "text-white" };
const MOBILE_LIMIT = 3;

export function UrgentCard({ items }: { items: UrgentItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const scrollable = items.length > MOBILE_LIMIT;

  return (
    <section className="flex flex-col rounded-[24px] bg-ink p-5 text-white lg:max-h-[430px] lg:rounded-card lg:p-8 lg:pt-7">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-medium lg:text-lg">ใกล้ปิดรับ</h2>
        <span className="text-xs text-on-ink-muted lg:text-[13px]">ยังไม่สมัคร · {items.length} รายการ</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-on-ink-muted">ไม่มีประกาศที่ใกล้ปิดรับ</p>
      ) : (
        <ul className={`mt-4 flex min-h-0 flex-1 flex-col gap-4 lg:mt-6 lg:gap-6 lg:overflow-y-auto thin-scroll-dark ${scrollable ? "lg:scroll-fade" : ""}`}>
          {items.map((u, i) => (
            <li key={u.app.id} className={`flex items-center gap-4 lg:gap-5 ${!expanded && i >= MOBILE_LIMIT ? "hidden lg:flex" : ""}`}>
              <div className={`flex w-[84px] shrink-0 items-end gap-1 lg:w-[120px] ${NUMBER_COLOR[u.level]}`}>
                <span className="text-[44px] font-extrabold leading-none tabular-nums lg:text-[64px]">{u.daysLeft}</span>
                <span className="text-[13px] font-medium lg:text-base">วัน</span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[17px] font-medium lg:text-xl">{u.app.company}</p>
                <p className="truncate text-[13px] text-on-ink-muted lg:text-sm">
                  {u.app.position || "ยังไม่เลือกตำแหน่ง"} · ปิด {formatThaiDate(u.app.applyClose!, { year: false })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {scrollable && !expanded && (
        <button onClick={() => setExpanded(true)} className="mt-2 min-h-11 self-start text-[13px] font-medium text-on-ink-muted lg:hidden">
          ดูทั้งหมด {items.length} รายการ
        </button>
      )}
    </section>
  );
}
