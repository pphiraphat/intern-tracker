"use client";
// "อัปเดตใหม่": status changes found by Gmail sync, plus emails the AI wasn't sure about.
// Desktop: scrolls inside the card. Mobile: shows 3, then "ดูทั้งหมด".
// "รับทราบ" (one item) and "รับทราบทั้งหมด" are saved to the hidden _updates tab; "เลิกทำ" shows for a few
// seconds after either and puts those items back.
// A "ต้องตรวจ" item is a dropdown: after reading the email, pick what it means and the application moves to
// that status (Sheet + calendar), as if Gmail sync had been sure.
import { useEffect, useState } from "react";
import type { Status, UpdateItem } from "@/lib/types";
import { IconArrowUpRight } from "./icons";
import { ReviewChip, StatusChip } from "./StatusChip";

const MOBILE_LIMIT = 3;
const UNDO_MS = 6000;
/** What an HR email can mean ("ยังไม่สมัคร" and "No Response" are never an email's outcome). */
const OUTCOMES: Status[] = ["Applied", "Pre-Screening", "Interviewed", "Offered", "Rejected / Cancelled"];

/** Saves acknowledgement; failures only log (the item simply shows again on the next load). */
function saveState(ids: string[], state: "seen" | "new") {
  fetch("/api/updates", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids, state }) }).catch(() => {});
}

export function UpdatesCard({ items: initial }: { items: UpdateItem[] }) {
  const [items, setItems] = useState(initial);
  const [undo, setUndo] = useState<UpdateItem[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function resolve(u: UpdateItem, status: Status) {
    setSaving(u.id);
    setError("");
    try {
      const res = await fetch("/api/updates", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: u.id, status }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
      setItems((all) => all.map((x) => (x.id === u.id ? { ...x, status } : x)));
    } catch (e) {
      setError(`${u.company}: ${e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"}`);
    } finally {
      setSaving(null);
    }
  }

  /**
   * The item's status, or for a "ต้องตรวจ" email with one application, a dropdown to pick its outcome
   * (`short` on the phone: the chevron says it opens, the row has no room for "· เลือกผล").
   */
  const badge = (u: UpdateItem, short = false) => {
    if (u.status) return <StatusChip status={u.status} />;
    if (!u.appId) return <ReviewChip />;
    // The chip shows the label; a transparent <select> on top of it opens the list (a visible select is as
    // wide as its longest option, too wide for the phone row).
    return (
      <span className="relative inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-full border border-warn-line bg-warn-bg py-1 pl-2.5 pr-2 text-xs font-medium text-warn-text focus-within:ring-2 focus-within:ring-warn-line">
        {saving === u.id ? "กำลังบันทึก…" : short ? "ต้องตรวจ" : "ต้องตรวจ · เลือกผล"}
        <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
        <select
          value=""
          disabled={saving === u.id}
          onChange={(e) => { if (e.target.value) void resolve(u, e.target.value as Status); }}
          aria-label={`ผลของอีเมลจาก ${u.company}`}
          title="อ่านอีเมลแล้วเลือกผล: สถานะใบสมัครจะเปลี่ยนตาม"
          className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-default"
        >
          <option value="">ต้องตรวจ · เลือกผล</option>
          {OUTCOMES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </span>
    );
  };

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  // Puts the acknowledged items back without dropping the ones still in the card.
  function restore() {
    if (!undo) return;
    saveState(undo.map((u) => u.id), "new");
    setItems((cur) => [...undo, ...cur.filter((c) => !undo.some((u) => u.id === c.id))]);
    setUndo(null);
  }

  const undoBar = undo && (
    <div role="status" className="flex items-center justify-between text-[13px]">
      <span className="text-muted">รับทราบ {undo.length} รายการแล้ว</span>
      <button onClick={restore} className="min-h-11 px-2 font-medium text-accent">
        เลิกทำ
      </button>
    </div>
  );

  if (items.length === 0) {
    if (!undoBar) return null;
    return <div className="rounded-[24px] border border-line bg-surface px-4 py-2 lg:rounded-card lg:px-6">{undoBar}</div>;
  }

  const scrollable = items.length > MOBILE_LIMIT;

  return (
    <section className="flex min-h-0 flex-col rounded-[24px] border border-line bg-surface px-4 pb-1.5 pt-2 lg:flex-1 lg:rounded-card lg:px-6 lg:pb-3 lg:pt-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-medium lg:text-lg">
          อัปเดตใหม่
          <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium tabular-nums text-white">{items.length}</span>
        </h2>
        <button
          onClick={() => { saveState(items.map((u) => u.id), "seen"); setUndo(items); setItems([]); }}
          className="-mr-2 min-h-11 px-2 text-[13px] font-medium text-muted hover:text-ink"
        >
          รับทราบทั้งหมด
        </button>
      </div>

      {undoBar}
      {error && (
        <p role="alert" className="py-1 text-[13px] font-medium text-st-rejected-fg">
          {error}
        </p>
      )}

      <ul className={`min-h-0 flex-1 lg:overflow-y-auto thin-scroll ${scrollable ? "lg:scroll-fade" : ""}`}>
        {items.map((u, i) => (
          <li
            key={u.id}
            className={`flex items-center gap-3 border-t border-line py-2 lg:py-3 ${!expanded && i >= MOBILE_LIMIT ? "hidden lg:flex" : ""}`}
          >
            <div className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-3">
              <p className="text-[15px] font-medium lg:w-28 lg:shrink-0 lg:truncate">{u.company}</p>
              <span className="hidden lg:inline-flex">{badge(u)}</span>
              <p className="truncate text-xs text-muted lg:text-[13px]">{u.meta}</p>
            </div>
            <span className="lg:hidden">{badge(u, true)}</span>
            {/* Mobile: 44px icon link. Desktop: text link. */}
            <a
              href={u.gmailUrl}
              aria-label={`ดูอีเมลจาก ${u.company}`}
              className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-accent lg:mr-0 lg:size-auto lg:gap-1 lg:text-[13px] lg:font-medium"
            >
              <span className="hidden lg:inline">ดูอีเมล</span>
              <IconArrowUpRight className="size-[18px] lg:size-[14px]" />
            </a>
            <button
              onClick={() => { saveState([u.id], "seen"); setUndo([u]); setItems((all) => all.filter((x) => x.id !== u.id)); }}
              aria-label={`รับทราบอัปเดตจาก ${u.company}`}
              title="รับทราบ"
              className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink lg:size-9"
            >
              <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12l5 5L20 7" />
              </svg>
            </button>
          </li>
        ))}
      </ul>

      {scrollable && !expanded && (
        <button onClick={() => setExpanded(true)} className="min-h-11 border-t border-line text-left text-[13px] font-medium text-muted lg:hidden">
          ดูทั้งหมด {items.length} รายการ
        </button>
      )}
    </section>
  );
}
