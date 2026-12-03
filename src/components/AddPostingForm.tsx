"use client";
// Add-posting page, split layout: ① paste on the left, ② review on the right (stacked on mobile).
// The original text stays visible next to the form so the user can check what the AI pulled out.
// Flow: "สรุปข้อมูล" → POST /api/extract (fetch page if a link, then Gemini) → review form → POST /api/applications.
// An image (poster / screenshot) can be pasted with Ctrl+V, dropped on the box, or picked with "แนบรูป";
// it replaces the text box until removed.
// From the Chrome extension: /add?from=extension receives the page's text + URL + title (see
// lib/extensionPayload.ts), fills the box and summarizes right away; the URL and title go along as hints,
// and the post's picture (if any) is read together with the text.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EXTENSION_EVENT, EXTENSION_GLOBAL, parseExtensionPayload, type ExtensionImage, type ExtensionPosting } from "@/lib/extensionPayload";
import { isImageFile, prepareImage, type PreparedImage } from "@/lib/imageUpload";
import type { NewApplication } from "@/lib/mapExtraction";
import type { PostingExtraction } from "@/lib/schema";
import { APPLY_CHANNELS, PROGRAM_TYPES, type Application } from "@/lib/types";
import { Field, SelectField, TextArea } from "./formFields";
import { applyDetailEdits, fieldsToHighlight } from "./reviewHelpers";

type Phase = "idle" | "loading" | "review";

/** What /api/extract returns on success. */
export type ExtractResponse = {
  extraction: PostingExtraction;
  application: NewApplication;
  sourceType: "text" | "url" | "image";
  sourceText: string;
  raw: string;
  promptVersion: string;
  model?: string;
};

/** `demo`: start in the review state with sample data (used only by the dev-only /demo pages for screenshots). */
export function AddPostingForm({ demo }: { demo?: { input: string; result: ExtractResponse } } = {}) {
  const [input, setInput] = useState(demo?.input ?? "");
  const [phase, setPhase] = useState<Phase>(demo ? "review" : "idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<ExtractResponse | null>(demo?.result ?? null);
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [dragging, setDragging] = useState(false);
  /** page the text came from (Chrome extension) — sent as hints and kept as the posting link */
  const [page, setPage] = useState<{ url: string | null; title: string | null } | null>(null);
  /** the post's picture from the extension, read along with the text (not the same as an attached image) */
  const [postImage, setPostImage] = useState<ExtensionImage | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const extensionTaken = useRef(false);
  const data = result?.extraction ?? null;
  const isUrl = /^https?:\/\/\S+$/.test(input.trim());

  // free the preview's object URL when the image is replaced or the page closes
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.previewUrl); }, [image]);

  async function attach(file: File | null | undefined) {
    if (!isImageFile(file)) {
      if (file) setError("รองรับเฉพาะไฟล์รูป (PNG, JPG, WebP, HEIC)");
      return;
    }
    setError("");
    setNotice("");
    try {
      setImage(await prepareImage(file));
    } catch {
      setError("รูปใหญ่เกินไป (เกิน 4 MB) หรือเปิดไม่ได้ ลองแคปหน้าจอใหม่");
    }
  }

  // Posting handed over by the Chrome extension (window variable if it arrived before this ran, event otherwise).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("from") !== "extension") return;
    const w = window as unknown as Record<string, unknown>;
    const take = (raw: unknown) => {
      const posting = parseExtensionPayload(raw);
      if (!posting || extensionTaken.current) return;
      extensionTaken.current = true;
      delete w[EXTENSION_GLOBAL];
      window.history.replaceState(null, "", "/add"); // a reload should not summarize again
      setInput(posting.text);
      setPage({ url: posting.url, title: posting.title });
      setPostImage(posting.image ?? null);
      void summarize(posting);
    };
    if (w[EXTENSION_GLOBAL]) take(w[EXTENSION_GLOBAL]);
    const onPosting = (e: Event) => take((e as CustomEvent).detail);
    window.addEventListener(EXTENSION_EVENT, onPosting);
    return () => window.removeEventListener(EXTENSION_EVENT, onPosting);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount; summarize gets the posting directly
  }, []);

  async function summarize(fromExtension?: ExtensionPosting) {
    const value = fromExtension ? fromExtension.text : input.trim();
    const context = fromExtension ? { url: fromExtension.url, title: fromExtension.title } : page;
    const withImage = fromExtension ? fromExtension.image : (postImage ?? undefined);
    const asUrl = !fromExtension && isUrl;
    if (!image && !value) {
      setError("วางลิงก์ ข้อความ หรือรูปประกาศก่อน");
      return;
    }
    setError("");
    setNotice("");
    setPhase("loading");
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          image
            ? { kind: "image", mimeType: image.mimeType, data: image.data }
            : asUrl
              ? { kind: "url", url: value }
              : { kind: "text", text: value, url: context?.url ?? undefined, title: context?.title ?? undefined, image: withImage },
        ),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message ?? "สรุปไม่สำเร็จ ลองใหม่อีกครั้ง");
        setPhase(result ? "review" : "idle");
        return;
      }
      setResult(body as ExtractResponse);
      setPhase("review");
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง");
      setPhase(result ? "review" : "idle");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
      {/* ① Paste */}
      <section
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.items).some((i) => i.kind === "file")) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          attach(e.dataTransfer.files[0]);
        }}
        className={`relative flex flex-col overflow-hidden rounded-[24px] border bg-surface lg:min-h-[560px] lg:rounded-card ${dragging ? "border-ink border-dashed" : "border-line"}`}
      >
        {phase === "loading" && <div className="ai-progress absolute inset-x-0 top-0" aria-hidden />}
        <StepTitle
          n={1}
          title="วางประกาศ"
          aside={
            image ? (
              <button type="button" onClick={() => setImage(null)} disabled={phase === "loading"} className="min-h-11 rounded-full px-3 text-[13px] font-medium text-muted hover:text-ink lg:min-h-9">
                ลบรูป
              </button>
            ) : (
              <button type="button" onClick={() => fileInput.current?.click()} disabled={phase === "loading"} className="min-h-11 rounded-full border border-field-line bg-page px-4 text-[13px] font-medium lg:min-h-9">
                แนบรูป
              </button>
            )
          }
        />
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
          className="sr-only"
          tabIndex={-1}
          aria-label="เลือกรูปประกาศ"
          onChange={(e) => {
            attach(e.target.files?.[0]);
            e.target.value = ""; // picking the same file again still fires onChange
          }}
        />
        {image ? (
          <div className="flex min-h-[220px] flex-1 items-start justify-center px-5 pb-4 lg:px-7">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, not an optimizable asset */}
            <img src={image.previewUrl} alt="รูปประกาศที่แนบ" className="max-h-[60vh] w-auto rounded-[14px] border border-line object-contain lg:max-h-[440px]" />
          </div>
        ) : (
          <>
            <label htmlFor="posting" className="sr-only">ลิงก์ ข้อความ หรือรูปประกาศ</label>
            <textarea
              id="posting"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setPage(null); // edited text may no longer be that page's
                if (error) setError("");
                if (notice) setNotice("");
              }}
              onPaste={(e) => {
                const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
                if (file) {
                  e.preventDefault();
                  attach(file);
                }
              }}
              placeholder={"วางลิงก์ประกาศ ข้อความ หรือรูป (Ctrl+V / ลากมาวาง)\n\nเว็บที่ต้องล็อกอิน (LinkedIn, JobsDB) ให้คัดลอกข้อความหรือแคปหน้าจอมาแทนลิงก์"}
              aria-invalid={!!error}
              aria-describedby="posting-status"
              className="min-h-[220px] flex-1 resize-none bg-transparent px-5 text-base leading-relaxed placeholder:text-muted focus:outline-none lg:px-7 lg:text-[15px]"
            />
            {postImage && (
              <div className="flex items-center gap-3 px-5 pb-4 lg:px-7">
                {/* eslint-disable-next-line @next/next/no-img-element -- inline picture handed over by the extension */}
                <img src={`data:${postImage.mimeType};base64,${postImage.data}`} alt="รูปในโพสต์" className="h-14 w-14 rounded-[10px] border border-line object-cover" />
                <p className="flex-1 text-[13px] text-muted">รูปในโพสต์ · AI อ่านพร้อมข้อความ</p>
                <button type="button" onClick={() => setPostImage(null)} disabled={phase === "loading"} className="min-h-11 rounded-full px-3 text-[13px] font-medium text-muted hover:text-ink lg:min-h-9">
                  ไม่ใช้รูป
                </button>
              </div>
            )}
          </>
        )}
        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-7">
          <p
            id="posting-status"
            role={error ? "alert" : notice ? "status" : undefined}
            className={`text-[13px] ${error ? "font-medium text-st-rejected-fg" : notice ? "font-medium text-warn-text" : "text-muted"}`}
          >
            {error ||
              notice ||
              (image
                ? `รูป · ${image.name} · AI อ่าน QR code ไม่ได้`
                : input.trim()
                  ? page?.url
                    ? `จาก Chrome extension · ${hostOf(page.url)}${postImage ? " · พร้อมรูปในโพสต์" : ""}`
                    : isUrl
                    ? "ลิงก์ · จะดึงข้อความจากหน้าเว็บ"
                    : `ข้อความ · ${input.trim().length.toLocaleString()} ตัวอักษร`
                  : "รองรับลิงก์ ข้อความ หรือรูปประกาศ")}
          </p>
          <button
            onClick={() => summarize()}
            disabled={phase === "loading"}
            aria-busy={phase === "loading"}
            className="min-h-11 rounded-full bg-ink px-6 text-sm font-medium text-white disabled:opacity-60"
          >
            {phase === "loading" ? "กำลังสรุป…" : phase === "review" ? "สรุปใหม่" : "สรุปข้อมูล"}
          </button>
        </div>
      </section>

      {/* ② Review */}
      <section className="flex flex-col rounded-[24px] border border-line bg-surface lg:rounded-card">
        <StepTitle
          n={2}
          title="ตรวจข้อมูล"
          aside={
            data && data.uncertainFields.length > 0 ? (
              <span className="whitespace-nowrap rounded-full border border-warn-line bg-warn-bg px-2.5 py-1 text-xs font-medium text-warn-text">
                ต้องตรวจ {data.uncertainFields.length} ช่อง
              </span>
            ) : null
          }
        />
        {phase === "review" && result ? (
          <ReviewForm key={result.raw} result={result} onCancel={() => { setResult(null); setPhase("idle"); }} />
        ) : (
          <EmptyReview loading={phase === "loading"} />
        )}
      </section>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function StepTitle({ n, title, aside }: { n: number; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 lg:px-7 lg:pt-6">
      <h2 className="flex items-center gap-2.5 text-base font-medium lg:text-lg">
        <span className="flex size-6 items-center justify-center rounded-full bg-ink text-xs font-medium text-white">{n}</span>
        {title}
      </h2>
      {aside}
    </div>
  );
}

function EmptyReview({ loading }: { loading: boolean }) {
  return (
    <div className="flex flex-1 flex-col gap-5 px-5 pb-6 lg:px-7">
      <p className="text-[13px] text-muted">{loading ? "กำลังอ่านประกาศ…" : "กด “สรุปข้อมูล” แล้วข้อมูลจะขึ้นที่นี่ให้ตรวจก่อนบันทึก"}</p>
      <div className={`flex flex-col gap-4 ${loading ? "animate-pulse" : ""}`} aria-hidden>
        {["บริษัท", "ตำแหน่ง", "ประเภท", "วันปิดรับสมัคร", "ช่องทางสมัคร"].map((l) => (
          <div key={l} className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-muted/60">{l}</span>
            <span className="h-[42px] rounded-[14px] border border-dashed border-line" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewForm({ result, onCancel }: { result: ExtractResponse; onCancel: () => void }) {
  const router = useRouter();
  const data = result.extraction;
  const app = result.application;
  const flagged = fieldsToHighlight(data);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [duplicate, setDuplicate] = useState<Application | null>(null);

  async function save(form: HTMLFormElement, confirmDuplicate = false) {
    const f = new FormData(form);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const application: NewApplication = {
      company: str("company"),
      position: str("position"),
      programType: str("programType"),
      applyClose: str("applyClose") || null,
      appliedDate: null,
      applyChannel: str("applyChannel"),
      status: "ยังไม่สมัคร",
      postingUrl: str("postingUrl"),
      notes: str("notes"),
      contacts: str("contacts"),
      interviewAt: null,
    };
    setSaving(true);
    setSaveError("");
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...result,
          application,
          extraction: applyDetailEdits(result.extraction, {
            qualifications: str("x_qualifications"),
            duration: str("x_duration"),
            period: str("x_period"),
            location: str("x_location"),
            compensation: str("x_compensation"),
            requiredDocuments: str("x_requiredDocuments"),
          }),
          confirmDuplicate,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setDuplicate(body.existing as Application);
        return;
      }
      if (!res.ok) {
        setSaveError(body.message ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setSaveError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        save(e.currentTarget);
      }}
    >
      <div className="grid gap-4 px-5 lg:px-7 xl:grid-cols-2">
        <Field name="company" label="บริษัท" required defaultValue={app.company} warn={flagged.has("company") || !app.company} hint="ประกาศไม่ระบุ — กรอกเอง" />
        <Field name="position" label="ตำแหน่ง" defaultValue={app.position} warn={flagged.has("position")} placeholder="ยังไม่เลือก — เว้นว่างไว้ได้" />
        {/* AI said "Unknown" → start empty and make the user pick; there is no "ไม่ระบุ" option */}
        <SelectField
          name="programType"
          label="ประเภท"
          required
          options={PROGRAM_TYPES}
          placeholder="เลือกประเภท"
          defaultValue={app.programType}
          warn={data.programType === "Unknown"}
          hint="ประกาศไม่ระบุ — เลือกเองก่อนบันทึก"
        />
        <Field name="applyClose" label="วันปิดรับสมัคร" type="date" defaultValue={app.applyClose ?? ""} warn={flagged.has("applyClose")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        <SelectField name="applyChannel" label="ช่องทางสมัคร" options={APPLY_CHANNELS} defaultValue={app.applyChannel} />
        <Field name="contacts" label="อีเมลติดต่อ" defaultValue={app.contacts} placeholder="โดเมนหรืออีเมล เช่น company.com" />
        <div className="xl:col-span-2">
          <Field name="postingUrl" label="ลิงก์ประกาศ" type="url" defaultValue={app.postingUrl} />
        </div>
        <div className="xl:col-span-2">
          <Field name="notes" label="หมายเหตุ" defaultValue={app.notes} />
        </div>
      </div>

      {/* Extra details: editable too, saved to the hidden _details sheet (not columns in the main sheet) */}
      <fieldset className="mx-5 mt-5 grid gap-4 border-t border-line pt-4 lg:mx-7 xl:grid-cols-2">
        <legend className="sr-only">ข้อมูลเพิ่มเติม</legend>
        <div className="xl:col-span-2">
          <TextArea name="x_qualifications" label="คุณสมบัติ (บรรทัดละข้อ)" defaultValue={data.qualifications.join("\n")} warn={flagged.has("qualifications")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        </div>
        <Field name="x_duration" label="ระยะเวลา" defaultValue={data.duration ?? ""} placeholder="เช่น 4 เดือน" warn={flagged.has("duration")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        <Field name="x_period" label="ช่วงฝึก" defaultValue={data.period ?? ""} placeholder="เช่น มิ.ย. – ก.ย." warn={flagged.has("period")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        <Field name="x_location" label="สถานที่" defaultValue={data.location ?? ""} warn={flagged.has("location")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        <Field name="x_compensation" label="ค่าตอบแทน" defaultValue={data.compensation ?? ""} warn={flagged.has("compensation")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        <div className="xl:col-span-2">
          <Field name="x_requiredDocuments" label="เอกสารที่ต้องใช้ (คั่นด้วย ,)" defaultValue={data.requiredDocuments.join(", ")} warn={flagged.has("requiredDocuments")} hint="ประกาศไม่ระบุ — กรอกเองหรือเว้นว่าง" />
        </div>
      </fieldset>

      {duplicate && (
        <div role="alert" className="mx-5 mt-5 flex flex-col gap-3 rounded-[14px] border border-warn-field bg-warn-bg p-4 text-sm text-warn-text lg:mx-7">
          <p>
            ลิงก์นี้มีอยู่ใน Sheet แล้ว: <b>{duplicate.company}</b>{duplicate.position ? ` · ${duplicate.position}` : ""}
            {duplicate.status ? ` (${duplicate.status})` : ""}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={(e) => save(e.currentTarget.form!, true)}
              className="min-h-11 rounded-full bg-ink px-4 text-sm font-medium text-white disabled:opacity-60"
            >
              บันทึกซ้ำอยู่ดี
            </button>
            <button type="button" onClick={() => setDuplicate(null)} className="min-h-11 rounded-full border border-field-line bg-page px-4 text-sm font-medium text-ink">
              ไม่บันทึก
            </button>
          </div>
        </div>
      )}
      {saveError && (
        <p role="alert" className="mx-5 mt-4 text-[13px] font-medium text-st-rejected-fg lg:mx-7">
          {saveError}
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-2.5 px-5 pb-5 pt-6 lg:px-7 lg:pb-6">
        <p className="text-xs text-muted">
          <span aria-hidden>*</span> ต้องกรอก
        </p>
        <div className="flex gap-2.5">
          <button type="button" onClick={onCancel} className="min-h-11 rounded-full border border-field-line bg-page px-5 text-sm font-medium">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} aria-busy={saving} className="min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-white disabled:opacity-60">
            {saving ? "กำลังบันทึก…" : "บันทึกลง Sheet"}
          </button>
        </div>
      </div>
    </form>
  );
}
