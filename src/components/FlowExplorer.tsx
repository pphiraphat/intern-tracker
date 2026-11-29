"use client";
// Interactive "how it works": pick a flow, press play, and watch each step travel between the parts
// of the system. Public page (/how-it-works), no data — only the architecture.
import { useEffect, useState } from "react";
import brandIcons from "@/lib/brandIcons.json";

type NodeId = "you" | "ext" | "gmail" | "app" | "script" | "gemini" | "sheet" | "calendar";
type Step = { from: NodeId; to: NodeId; title: string; detail: string };
type Flow = { id: string; name: string; thai: string; steps: Step[] };

const NODES: Record<NodeId, { x: number; y: number; label: string; sub: string }> = {
  you: { x: 110, y: 100, label: "You", sub: "phone / laptop" },
  ext: { x: 110, y: 250, label: "Chrome extension", sub: "one click on a posting" },
  gmail: { x: 110, y: 400, label: "Gmail", sub: "read-only" },
  app: { x: 458, y: 175, label: "InternTracker", sub: "Next.js on Vercel" },
  script: { x: 458, y: 400, label: "Apps Script", sub: "inside the Sheet" },
  gemini: { x: 806, y: 80, label: "Gemini", sub: "AI extraction" },
  sheet: { x: 806, y: 240, label: "Google Sheet", sub: "the database" },
  calendar: { x: 806, y: 400, label: "Google Calendar", sub: "deadlines & interviews" },
};
const W = 224;
const H = 64;

const FLOWS: Flow[] = [
  {
    id: "add",
    name: "Add a posting",
    thai: "เพิ่มประกาศ",
    steps: [
      { from: "you", to: "app", title: "Paste a link, text or screenshot", detail: "On the add page: a posting's link (the server fetches it), its text, or a screenshot of a poster." },
      { from: "ext", to: "app", title: "…or one click in the extension", detail: "On any posting page — even behind a login (LinkedIn, JobsDB) — the extension sends that page's text and link to the add page, which starts the summary by itself." },
      { from: "app", to: "app", title: "Fetch & clean the page", detail: "For a link, the server fetches the page (blocking private/internal addresses) and keeps only the readable text plus apply links." },
      { from: "app", to: "gemini", title: "Ask Gemini — with a strict JSON schema", detail: "The prompt says: never guess. Unknown → null, unclear → listed in uncertainFields. Buddhist-era years are converted." },
      { from: "gemini", to: "app", title: "Validate the answer", detail: "Zod checks the shape; dates are normalised; a month-only application period becomes the next closing date, flagged. Busy model → retry, then a fallback model." },
      { from: "app", to: "you", title: "Review before saving", detail: "Uncertain or empty fields are highlighted (ต้องตรวจ). A duplicate link is caught before it is saved twice." },
      { from: "app", to: "sheet", title: "Save to your own Sheet", detail: "A new row in the existing \"Intern Tracker\" sheet, matched by column name. AI details and the raw answer go to hidden tabs." },
      { from: "app", to: "calendar", title: "Add the deadline to the calendar", detail: "An all-day “ปิดรับ” event with reminders 3 days and 1 day before — removed automatically once you apply." },
    ],
  },
  {
    id: "gmail",
    name: "Gmail sync",
    thai: "อัปเดตจากอีเมล HR",
    steps: [
      { from: "script", to: "gmail", title: "Every hour: read new emails", detail: "An Apps Script trigger in the Sheet reads emails received since the last run — read-only (gmail.readonly)." },
      { from: "script", to: "app", title: "Send them to the app", detail: "POST /api/gmail/ingest with a shared secret (the script can't sign in like a person)." },
      { from: "app", to: "app", title: "Match each email to an application", detail: "By company domain, a personal HR address, or the company name. Emails that match nothing are dropped and never reach the AI." },
      { from: "app", to: "gemini", title: "Classify only the matched ones", detail: "Confirmation, test, interview, offer, rejection, other or unrelated — plus an interview date only if the email states it clearly." },
      { from: "app", to: "sheet", title: "Move the status forward", detail: "Fixed rules: forward only (rejection from any step), never touch closed rows, add a note. Unclear or name-only matches become “ต้องตรวจ” instead." },
      { from: "app", to: "calendar", title: "Interview → calendar event", detail: "A 1-hour event in Bangkok time with reminders a day and an hour before." },
      { from: "app", to: "you", title: "Shown on the dashboard", detail: "Every change appears in the “อัปเดตใหม่” card with a link to the email; acknowledge with ✓ (undo available)." },
    ],
  },
  {
    id: "sheet",
    name: "Edit in the Sheet",
    thai: "แก้ใน Sheet แล้วปฏิทินตาม",
    steps: [
      { from: "you", to: "sheet", title: "Edit the Sheet directly", detail: "Change a deadline, a status or delete a row — the Sheet stays yours to edit by hand." },
      { from: "sheet", to: "script", title: "The Sheet notices the change", detail: "An installable “on change” trigger fires; edits within 3 seconds are combined into one sync." },
      { from: "script", to: "app", title: "Ask the app to sync", detail: "POST /api/calendar/sync with the shared secret." },
      { from: "app", to: "sheet", title: "Compare with what the calendar has", detail: "Each event's fingerprint is kept in a hidden _calendar tab; only events that differ — or belong to deleted rows — are touched." },
      { from: "app", to: "calendar", title: "Update just the changed events", detail: "Event ids come from the application id, so saving twice never creates duplicates. The dashboard runs the same check as a backup." },
    ],
  },
];

/**
 * Full-colour service logos (src/lib/brandIcons.json — sources and licenses listed per icon). "You" is a plain person icon; InternTracker uses the app's own "iT" mark.
 */
const BRAND = brandIcons.icons as Record<string, { title: string; viewBox: string; svg: string }>;
const PERSON = ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"];

function NodeIcon({ id, x, y, on }: { id: NodeId; x: number; y: number; on: boolean }) {
  if (id === "app") {
    // the app's logo (src/app/icon.svg), inverted when the node is active
    return (
      <svg x={x} y={y} width={28} height={28} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="10" fill={on ? "#ffffff" : "#0b0b0c"} />
        <g fill={on ? "#0b0b0c" : "#ffffff"}>
          <rect x="7" y="13.5" width="5" height="11.5" rx="1.2" />
          <path d="M7.7 7h16.6a1.2 1.2 0 0 1 1.2 1.2v2.6a1.2 1.2 0 0 1-1.2 1.2h-4.8v11.8a1.2 1.2 0 0 1-1.2 1.2h-2.6a1.2 1.2 0 0 1-1.2-1.2V12H7.7a1.2 1.2 0 0 1-1.2-1.2V8.2A1.2 1.2 0 0 1 7.7 7z" />
        </g>
      </svg>
    );
  }
  if (id === "you") {
    return (
      <svg x={x} y={y} width={28} height={28} viewBox="0 0 24 24" fill="none" stroke={on ? "#ffffff" : "#0b0b0c"} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {PERSON.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    );
  }
  const brand = BRAND[id];
  // static logo markup from our own JSON file (no user input)
  return <svg x={x + 1} y={y + 1} width={26} height={26} viewBox={brand.viewBox} aria-hidden dangerouslySetInnerHTML={{ __html: brand.svg }} />;
}

const STEP_MS = 3200;

/** Path between two different node boxes (a step that stays inside one node draws no line). */
function edgePath(a: NodeId, b: NodeId): string {
  const p = NODES[a];
  const q = NODES[b];
  const ax = p.x + W / 2;
  const ay = p.y + H / 2;
  const bx = q.x + W / 2;
  const by = q.y + H / 2;
  // leave/enter through the side that faces the other node
  const sx = Math.abs(bx - ax) > 40 ? ax + (bx > ax ? W / 2 : -W / 2) : ax;
  const sy = Math.abs(bx - ax) > 40 ? ay : ay + (by > ay ? H / 2 : -H / 2);
  const ex = Math.abs(bx - ax) > 40 ? bx + (bx > ax ? -W / 2 : W / 2) : bx;
  const ey = Math.abs(bx - ax) > 40 ? by : by + (by > ay ? -H / 2 : H / 2);
  const mx = (sx + ex) / 2;
  return Math.abs(bx - ax) > 40 ? `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}` : `M ${sx} ${sy} L ${ex} ${ey}`;
}

/**
 * Deep link: /how-it-works?flow=gmail&step=3 opens that flow at that step (also used to render GIF frames).
 * The page reads the query and passes it in, so the first render already shows the right step.
 */
function startFrom(flow: string | undefined, step: string | undefined): { flowId: string; step: number } {
  const f = FLOWS.find((x) => x.id === flow) ?? FLOWS[0];
  const n = Number(step);
  return { flowId: f.id, step: Number.isInteger(n) && n >= 1 && n <= f.steps.length ? n - 1 : 0 };
}

export function FlowExplorer({ query }: { query?: { flow?: string; step?: string } }) {
  const initial = startFrom(query?.flow, query?.step);
  const [flowId, setFlowId] = useState(initial.flowId);
  const [step, setStep] = useState(initial.step);
  const [playing, setPlaying] = useState(false);
  const flow = FLOWS.find((f) => f.id === flowId)!;
  const current = flow.steps[step];
  const last = flow.steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (step < last) setStep(step + 1);
      else setPlaying(false);
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, last]);

  const choose = (id: string) => {
    setFlowId(id);
    setStep(0);
    setPlaying(false);
  };
  const play = () => {
    if (step === last) setStep(0);
    setPlaying(true);
  };

  const used = new Set(flow.steps.flatMap((s) => [s.from, s.to]));
  const active = new Set([current.from, current.to]);

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Flows" className="flex flex-wrap gap-2">
        {FLOWS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={f.id === flowId}
            onClick={() => choose(f.id)}
            className={`flex min-h-11 flex-col items-start justify-center rounded-full border px-5 text-left text-sm font-medium ${f.id === flowId ? "border-ink bg-ink text-white" : "border-line bg-page hover:border-ink"}`}
          >
            {f.name}
            <span className={`text-[11px] font-normal ${f.id === flowId ? "text-on-ink-muted" : "text-muted"}`}>{f.thai}</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-[24px] border border-line bg-surface lg:rounded-card">
        <svg viewBox="0 0 1140 500" className="block h-auto w-full" role="img" aria-label={`Diagram: ${flow.name}, step ${step + 1} of ${flow.steps.length}: ${current.title}`}>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="#0b0b0c" />
            </marker>
          </defs>
          {/* every step of this flow, faint */}
          {flow.steps.map((s, i) =>
            s.from === s.to ? null : <path key={i} d={edgePath(s.from, s.to)} fill="none" stroke={i < step ? "#8e918f" : "#e3e5e8"} strokeWidth={2} />,
          )}
          {/* the current step (work inside the app itself, e.g. fetching a page, only highlights its box) */}
          {current.from !== current.to && (
            <>
              <path key={`${flowId}-${step}`} d={edgePath(current.from, current.to)} fill="none" stroke="#0b0b0c" strokeWidth={3} strokeDasharray="8 7" markerEnd="url(#arrow)" className="flow-dash" />
              <circle key={`dot-${flowId}-${step}`} r="9" fill="#1967d2">
                <animateMotion dur="1.6s" repeatCount="indefinite" path={edgePath(current.from, current.to)} />
              </circle>
            </>
          )}
          {(Object.keys(NODES) as NodeId[]).map((id) => {
            const n = NODES[id];
            const on = active.has(id);
            const inFlow = used.has(id);
            return (
              <g key={id} opacity={inFlow ? 1 : 0.35}>
                <rect x={n.x} y={n.y} width={W} height={H} rx={18} fill={on ? "#0b0b0c" : "#ffffff"} stroke={on ? "#0b0b0c" : "#e3e5e8"} strokeWidth={2} />
                <NodeIcon id={id} x={n.x + 16} y={n.y + (H - 28) / 2} on={on} />
                <text x={n.x + 56} y={n.y + 28} fontSize="17" fontWeight={600} fill={on ? "#ffffff" : "#0b0b0c"}>
                  {n.label}
                </text>
                <text x={n.x + 56} y={n.y + 48} fontSize="12.5" fill={on ? "#9aa0a6" : "#5f6368"}>
                  {n.sub}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-col gap-4 rounded-[24px] border border-line bg-page p-5 lg:flex-row lg:items-center lg:justify-between lg:rounded-card lg:p-6">
        <div aria-live="polite" className="min-w-0">
          <p className="text-xs font-medium text-muted">
            Step {step + 1} / {flow.steps.length}
          </p>
          <h2 className="mt-1 text-lg font-semibold">{current.title}</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">{current.detail}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }} disabled={step === 0} aria-label="Previous step" className="flex size-11 items-center justify-center rounded-full border border-field-line disabled:opacity-40">
            ‹
          </button>
          <button onClick={playing ? () => setPlaying(false) : play} className="flex min-h-11 min-w-28 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white">
            {playing ? "❚❚ Pause" : step === last ? "↺ Replay" : "▶ Play"}
          </button>
          <button onClick={() => { setPlaying(false); setStep(Math.min(last, step + 1)); }} disabled={step === last} aria-label="Next step" className="flex size-11 items-center justify-center rounded-full border border-field-line disabled:opacity-40">
            ›
          </button>
        </div>
      </div>

      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {flow.steps.map((s, i) => (
          <li key={i}>
            <button
              onClick={() => { setPlaying(false); setStep(i); }}
              aria-current={i === step ? "step" : undefined}
              className={`flex min-h-11 w-full items-start gap-2 rounded-[16px] border px-3 py-2.5 text-left text-[13px] ${i === step ? "border-ink bg-ink text-white" : "border-line bg-page hover:border-ink"}`}
            >
              <span className="font-semibold tabular-nums">{i + 1}.</span>
              <span>{s.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
