"use client";
// Edit one application: every sheet column plus the AI details. Sized for a laptop
// window (~800px tall) without scrolling: delete sits top right, save/cancel bottom right (sticky on phones), 4 fields per row.
// The status chip follows the status dropdown live. Only changed fields are sent
// (rows typed by hand in the Sheet may hold values outside the dropdowns; untouched ones stay).
// Delete asks for confirmation inline and removes the row from the Sheet.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { todayIso } from "@/lib/dates";
import type { PostingExtraction } from "@/lib/schema";
import { APPLY_CHANNELS, PROGRAM_TYPES, STATUSES, type Application, type Status } from "@/lib/types";
import { Field, SelectField, TextArea } from "./formFields";
import { applyDetailEdits, baseDetails } from "./reviewHelpers";
import { StatusChip } from "./StatusChip";

const SHEET_FIELDS = ["company", "position", "programType", "status", "applyClose", "appliedDate", "interviewAt", "applyChannel", "contacts", "postingUrl", "notes"] as const;
const btn = "flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-medium lg:min-h-10 disabled:opacity-60";

export function EditApplicationForm({ app, details }: { app: Application; details: PostingExtraction | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"" | "saving" | "deleting">("");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [status, setStatus] = useState<string>(app.status);
  const [appliedDate, setAppliedDate] = useState(app.appliedDate ?? "");
  const d = details ?? baseDetails(app);
  const interviewValue = app.interviewAt ? (app.interviewAt.length === 10 ? `${app.interviewAt}T00:00` : app.interviewAt) : "";
  const notApplied = status === "ยังไม่สมัคร" || status === "";

  function markAppliedToday() {
    setStatus("Applied");
    if (!appliedDate) setAppliedDate(todayIso());
  }

  async function send(method: "PATCH" | "DELETE", body?: unknown): Promise<boolean> {
    setError("");
    try {
      const res = await fetch(`/api/applications/${app.id}`, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        setError(res.status === 404 ? "ไม่พบรายการนี้ใน Sheet แล้ว" : method === "DELETE" ? "ลบไม่สำเร็จ ลองใหม่อีกครั้ง" : "บันทึกไม่สำเร็จ ตรวจข้อมูลแล้วลองใหม่");
        return false;
      }
      router.push("/");
      router.refresh();
      return true;
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง");
      return false;
    }
  }

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const next: Record<(typeof SHEET_FIELDS)[number], string | null> = {
      company: str("company"),
      position: str("position"),
      programType: str("programType"),
      status,
      applyClose: str("applyClose") || null,
      appliedDate: appliedDate || null,
      interviewAt: str("interviewAt") || null,
      applyChannel: str("applyChannel"),
      contacts: str("contacts"),
      postingUrl: str("postingUrl"),
      notes: str("notes"),
    };
    const same = (a: string | null, b: string | null) => (a || null) === (b || null); // "" and null both mean empty
    const patch: Record<string, unknown> = {};
    for (const k of SHEET_FIELDS) {
      const before = k === "interviewAt" ? interviewValue : app[k];
      if (!same(next[k], before)) patch[k] = next[k];
    }
    const editedDetails = applyDetailEdits(d, {
      qualifications: str("x_qualifications"),
      duration: str("x_duration"),
      period: str("x_period"),
      location: str("x_location"),
      compensation: str("x_compensation"),
      requiredDocuments: str("x_requiredDocuments"),
    });
    if (JSON.stringify(editedDetails) !== JSON.stringify(d)) patch.details = editedDetails;
    if (!Object.keys(patch).length) {
      router.push("/");
      return;
    }
    setBusy("saving");
    if (!(await send("PATCH", patch))) setBusy("");
  }

  async function remove() {
    setBusy("deleting");
    if (!(await send("DELETE"))) setBusy("");
  }

  // A value outside the dropdown list (typed by hand in the Sheet) is still shown as an option.
  const withCurrent = (opts: readonly string[], v: string) => (v && !opts.includes(v) ? [...opts, v] : opts);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(e.currentTarget);
      }}
      className="flex flex-col gap-5"
    >
      {/* Title, live status, delete */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-3 lg:pt-6">
        <div className="flex min-w-0 items-end gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[28px] font-semibold leading-tight lg:text-[32px]">{app.company || "ไม่ระบุบริษัท"}</h1>
            <p className="truncate text-[13px] text-muted lg:text-sm">{app.position || "ยังไม่เลือกตำแหน่ง"}</p>
          </div>
          <span className="mb-1 shrink-0">
            <StatusChip status={status as Status} />
          </span>
        </div>
        <button type="button" onClick={() => setConfirmDelete(true)} disabled={!!busy} className={`${btn} border border-line bg-page text-st-rejected-fg hover:border-st-rejected-fg`}>
          ลบ
        </button>
      </div>

      {confirmDelete && (
        <div role="alertdialog" aria-labelledby="del-title" className="flex flex-col gap-3 rounded-[20px] border border-st-rejected-fg/40 bg-st-rejected-bg p-4 text-sm text-st-rejected-fg sm:flex-row sm:items-center sm:justify-between">
          <p id="del-title">
            ลบ <b>{app.company || "รายการนี้"}</b> ออกจาก Google Sheet ถาวร? ถ้าแค่ไม่สมัครแล้ว เปลี่ยนสถานะเป็น <b>Rejected / Cancelled</b> แทนได้
          </p>
          <div className="flex shrink-0 gap-2">
            {/* Safe choice left, destructive right: same order as ยกเลิก / บันทึก at the bottom */}
            <button type="button" onClick={() => setConfirmDelete(false)} className={`${btn} border border-field-line bg-page text-ink`}>
              ไม่ลบ
            </button>
            <button type="button" onClick={remove} disabled={busy === "deleting"} className={`${btn} bg-st-rejected-fg text-white`}>
              {busy === "deleting" ? "กำลังลบ…" : "ลบถาวร"}
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Main sheet columns */}
        <section className="grid content-start gap-x-4 gap-y-4 rounded-[24px] border border-line bg-surface p-5 lg:p-7 sm:grid-cols-2 xl:grid-cols-4 lg:rounded-card">
          <h2 className="text-base font-semibold sm:col-span-2 xl:col-span-4">ข้อมูลใน Sheet</h2>
          <Field name="company" label="บริษัท" required defaultValue={app.company} />
          <Field name="position" label="ตำแหน่ง" defaultValue={app.position} placeholder="ยังไม่เลือก — เว้นว่างไว้ได้" />
          <SelectField name="programType" label="ประเภท" required options={withCurrent(PROGRAM_TYPES, app.programType)} placeholder="เลือกประเภท" defaultValue={app.programType} />
          <div className="flex flex-col gap-1">
            <SelectField name="status" label="สถานะ" required options={withCurrent(STATUSES, status)} placeholder="เลือกสถานะ" value={status} onChange={setStatus} />
            {notApplied && (
              <button type="button" onClick={markAppliedToday} className="min-h-11 self-start text-[13px] font-medium text-accent lg:min-h-0">
                ✓ สมัครแล้ววันนี้
              </button>
            )}
          </div>

          <Field name="applyClose" label="วันปิดรับสมัคร" type="date" defaultValue={app.applyClose ?? ""} />
          <Field name="appliedDate" label="วันที่สมัคร" type="date" value={appliedDate} onChange={(e) => setAppliedDate(e.target.value)} />
          <Field name="interviewAt" label="วันสัมภาษณ์" type="datetime-local" defaultValue={interviewValue} />
          <SelectField name="applyChannel" label="ช่องทางสมัคร" options={withCurrent(APPLY_CHANNELS, app.applyChannel)} placeholder="เลือกช่องทาง" defaultValue={app.applyChannel} />

          <Field name="contacts" label="อีเมลติดต่อ" defaultValue={app.contacts} placeholder="เช่น company.com" />
          <div className="sm:col-span-2 xl:col-span-3">
            <Field name="postingUrl" label="ลิงก์ประกาศ" type="url" defaultValue={app.postingUrl} />
          </div>
          <div className="sm:col-span-2 xl:col-span-4">
            <TextArea name="notes" label="หมายเหตุ" rows={3} defaultValue={app.notes} />
          </div>
        </section>

        {/* AI details (saved to the hidden _details sheet) */}
        <section className="grid content-start gap-x-4 gap-y-4 rounded-[24px] border border-line bg-surface p-5 lg:p-7 sm:grid-cols-2 lg:rounded-card">
          <h2 className="text-base font-semibold sm:col-span-2">ข้อมูลเพิ่มเติม</h2>
          <div className="sm:col-span-2">
            <TextArea name="x_qualifications" label="คุณสมบัติ (บรรทัดละข้อ)" rows={6} defaultValue={d.qualifications.join("\n")} />
          </div>
          <Field name="x_duration" label="ระยะเวลา" defaultValue={d.duration ?? ""} />
          <Field name="x_period" label="ช่วงฝึก" defaultValue={d.period ?? ""} />
          <Field name="x_location" label="สถานที่" defaultValue={d.location ?? ""} />
          <Field name="x_compensation" label="ค่าตอบแทน" defaultValue={d.compensation ?? ""} />
          <div className="sm:col-span-2">
            <Field name="x_requiredDocuments" label="เอกสารที่ต้องใช้ (คั่นด้วย ,)" defaultValue={d.requiredDocuments.join(", ")} />
          </div>
        </section>
      </div>

      {/* Bottom actions: sticky on phones so save is reachable without scrolling back up */}
      <div className="sticky bottom-0 -mx-4 flex flex-col gap-3 border-t border-line bg-page/90 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        {error && (
          <p role="alert" className="text-[13px] font-medium text-st-rejected-fg">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <div className="flex gap-2">
            <Link href="/" className={`${btn} border border-field-line bg-page`}>
              ยกเลิก
            </Link>
            <button type="submit" disabled={!!busy} aria-busy={busy === "saving"} className={`${btn} bg-ink text-white`}>
              {busy === "saving" ? "กำลังบันทึก…" : "บันทึก"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
