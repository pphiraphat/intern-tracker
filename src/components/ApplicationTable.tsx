"use client";
// "ทั้งหมด": every application, filterable by status and program type.
// Desktop shows a table; mobile shows a compact list.
import Link from "next/link";
import { useState } from "react";
import { filterApplications } from "@/lib/dashboard";
import { formatThaiDate } from "@/lib/dates";
import { PROGRAM_TYPES, type Application, type Status } from "@/lib/types";
import { IconChevronDown } from "./icons";
import { StatusChip } from "./StatusChip";

const STATUS_FILTERS: (Status | "all")[] = ["all", "ยังไม่สมัคร", "Applied", "Interviewed", "Offered", "Rejected / Cancelled"];
const filterLabel = (s: Status | "all") => (s === "all" ? "ทั้งหมด" : s === "Rejected / Cancelled" ? "Rejected" : s);

export function ApplicationTable({ apps }: { apps: Application[] }) {
  const [status, setStatus] = useState<Status | "all">("all");
  const [type, setType] = useState<string>("all");
  const rows = filterApplications(apps, status, type);

  if (apps.length === 0) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-[24px] border border-line bg-surface px-6 py-12 text-center lg:rounded-card">
        <h2 className="text-base font-medium lg:text-lg">ยังไม่มีประกาศ</h2>
        <p className="max-w-sm text-sm text-muted">เพิ่มประกาศแรกด้วยการวางลิงก์หรือข้อความ แล้วรายการทั้งหมดจะแสดงที่นี่</p>
        <Link href="/add" className="mt-1 flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-white">
          + เพิ่มประกาศ
        </Link>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-[24px] border border-line bg-surface lg:rounded-card">
      <div className="flex flex-col gap-3 px-4 pb-3 pt-4 lg:flex-row lg:items-center lg:justify-between lg:px-6 lg:pb-4 lg:pt-5">
        <h2 className="text-base font-medium lg:text-lg">ทั้งหมด</h2>
        <div className="flex flex-wrap items-center gap-2 lg:gap-4">
          <label className="relative flex items-center rounded-full border border-line bg-page">
            <span className="sr-only">ประเภท</span>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="min-h-11 appearance-none bg-transparent pl-3.5 pr-8 text-[13px] focus:outline-none lg:min-h-9"
            >
              <option value="all">ประเภท: ทั้งหมด</option>
              {PROGRAM_TYPES.map((t) => (
                <option key={t} value={t}>
                  ประเภท: {t}
                </option>
              ))}
            </select>
            <IconChevronDown className="pointer-events-none absolute right-3 text-muted" />
          </label>
          <span className="hidden h-6 w-px bg-line lg:block" aria-hidden />
          <div role="group" aria-label="กรองตามสถานะ" className="no-scrollbar -m-1 flex gap-2 overflow-x-auto p-1">{/* p-1 keeps focus rings from being clipped */}
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                aria-pressed={status === s}
                className={`min-h-11 whitespace-nowrap rounded-full px-3.5 text-xs lg:min-h-9 lg:text-[13px] ${
                  status === s ? "bg-ink font-medium text-white" : "border border-line bg-page"
                }`}
              >
                {filterLabel(s)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop table */}
      <table className="hidden w-full text-left text-[15px] lg:table">
        <thead>
          <tr className="text-xs font-medium text-muted">
            <th className="w-[220px] px-6 pb-2.5 font-medium">บริษัท</th>
            <th className="pb-2.5 font-medium">ตำแหน่ง</th>
            <th className="w-[120px] pb-2.5 font-medium">ประเภท</th>
            <th className="w-[160px] pb-2.5 font-medium">วันปิดรับสมัคร</th>
            <th className="w-[180px] pb-2.5 pr-6 font-medium">สถานะ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            // whole row is clickable: the company link's ::after stretches over the row
            <tr key={a.id} className="relative cursor-pointer border-t border-line hover:bg-white/70">
              <td className="px-6 py-4 font-medium">
                <Link href={`/applications/${a.id}`} className="after:absolute after:inset-0 after:content-['']">
                  {a.company || "ไม่ระบุบริษัท"}
                </Link>
              </td>
              <td className="py-4">{a.position || <span className="text-muted">ยังไม่เลือก</span>}</td>
              <td className="py-4 text-muted">{a.programType}</td>
              <td className="py-4 text-muted">{a.applyClose ? formatThaiDate(a.applyClose) : "ไม่ระบุ"}</td>
              <td className="py-4 pr-6">
                <StatusChip status={a.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Mobile list */}
      <ul className="lg:hidden">
        {rows.map((a) => (
          <li key={a.id} className="border-t border-line">
            <Link href={`/applications/${a.id}`} className="flex items-center gap-3 px-4 py-3.5 active:bg-white/70">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium">{a.company || "ไม่ระบุบริษัท"}</p>
                <p className="truncate text-[13px] text-muted">
                  {a.position || "ยังไม่เลือกตำแหน่ง"}
                  {a.status === "ยังไม่สมัคร" && a.applyClose ? ` · ปิด ${formatThaiDate(a.applyClose, { year: false })}` : ""}
                </p>
              </div>
              <StatusChip status={a.status} />
            </Link>
          </li>
        ))}
      </ul>

      {rows.length === 0 && <p className="border-t border-line px-6 py-8 text-center text-sm text-muted">ไม่มีรายการที่ตรงกับตัวกรอง</p>}
    </section>
  );
}
