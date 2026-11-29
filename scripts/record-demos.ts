// Records the README demo clips (assets/demo-*.webp + assets/video/demo-*.mp4) from the real UI, using the dev-only /demo pages.
// Drives headless Chrome over the DevTools Protocol (no extra packages): moves a visible cursor, clicks,
// types, and answers the app's API calls with sample data, so no Google Sheet, Gemini or login is used.
//
// Usage (dev server running on :3000, ideally with devIndicators off so the "N" button is hidden):
//   npx tsx scripts/record-demos.ts            # all clips
//   npx tsx scripts/record-demos.ts add edit   # some clips
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { DEMO_EXTRACTION, DEMO_POSTING_TEXT } from "../src/app/demo/sampleData";
import { mapExtractionToApplication } from "../src/lib/mapExtraction";

const BASE = "http://localhost:3000";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PYTHON = process.env.PYTHON ?? "python";
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const PORT = 9333;
const FPS = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const POSTING_URL = "https://careers.nova-robotics.example/jobs/robotics-intern";
const EXTRACT_RESPONSE = {
  extraction: DEMO_EXTRACTION,
  application: mapExtractionToApplication(DEMO_EXTRACTION, POSTING_URL),
  sourceType: "text",
  sourceText: DEMO_POSTING_TEXT,
  raw: JSON.stringify(DEMO_EXTRACTION),
  promptVersion: "demo",
  model: "demo",
};

// ---------- minimal DevTools Protocol client ----------
type Msg = { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message: string } };
class CDP {
  private id = 0;
  private pending = new Map<number, (m: Msg) => void>();
  private listeners = new Map<string, ((p: Record<string, unknown>) => void)[]>();
  constructor(private ws: WebSocket) {
    ws.addEventListener("message", (ev) => {
      const m: Msg = JSON.parse(String(ev.data));
      if (m.id !== undefined) this.pending.get(m.id)?.(m), this.pending.delete(m.id);
      else if (m.method) for (const l of this.listeners.get(m.method) ?? []) l(m.params ?? {});
    });
  }
  static async connect(url: string) {
    const ws = new WebSocket(url);
    await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
    return new CDP(ws);
  }
  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result as T))));
  }
  on(method: string, fn: (p: Record<string, unknown>) => void) {
    this.listeners.set(method, [...(this.listeners.get(method) ?? []), fn]);
  }
  off(method: string, fn: (p: Record<string, unknown>) => void) {
    this.listeners.set(method, (this.listeners.get(method) ?? []).filter((x) => x !== fn));
  }
  once(method: string) {
    return new Promise<Record<string, unknown>>((res) => {
      const fn = (p: Record<string, unknown>) => {
        this.listeners.set(method, (this.listeners.get(method) ?? []).filter((x) => x !== fn));
        res(p);
      };
      this.on(method, fn);
    });
  }
  close() {
    this.ws.close();
  }
}

// ---------- page helpers ----------
let cdp: CDP;
const js = async <T = unknown>(expression: string): Promise<T> => {
  const r = await cdp.send<{ result: { value: T }; exceptionDetails?: unknown }>("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`evaluate failed: ${expression.slice(0, 80)}`);
  return r.result.value;
};

const CURSOR = `(() => {
  if (document.getElementById('demo-cursor')) return;
  const c = document.createElement('div');
  c.id = 'demo-cursor';
  c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z" fill="#0b0b0c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: (window.__cx ?? innerWidth * 0.6) + 'px', top: (window.__cy ?? innerHeight * 0.5) + 'px', zIndex: 2147483647, pointerEvents: 'none', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' });
  document.documentElement.appendChild(c);
})()`;

async function goto(path: string, settle = 2000) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url: BASE + path });
  await loaded;
  await sleep(settle);
  await js(CURSOR);
}

/** Centre of the first element matching the selector (and, optionally, whose text equals/contains `text`). */
async function locate(selector: string, text?: string, exact = false) {
  const p = await js<{ x: number; y: number; scrollTo?: number } | null>(`(async () => {
    // only elements actually on screen (e.g. the desktop and phone headers both have an account button)
    const all = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const t = ${JSON.stringify(text ?? null)};
    const el = t === null ? all[0] : all.find((e) => ${exact ? "e.textContent.trim() === t" : "e.textContent.includes(t)"});
    if (!el) return null;
    const r0 = el.getBoundingClientRect();
    // scroll only for elements in the page flow that are off screen (fixed ones never move)
    const fixed = getComputedStyle(el).position === 'fixed' || !!el.closest('header');
    if (!fixed && (r0.top < 0 || r0.bottom > innerHeight - 20)) return { scrollTo: scrollY + r0.top + r0.height / 2 - innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!p) throw new Error(`not found: ${selector} ${text ?? ""}`);
  if (p.scrollTo !== undefined) {
    await scrollTo(p.scrollTo, 300);
    return locate(selector, text, exact);
  }
  return p;
}

/** Waits (up to `ms`) until the element exists — pages and AI answers can take a moment. */
async function waitFor(selector: string, text?: string, exact = false, ms = 8000) {
  const until = Date.now() + ms;
  for (;;) {
    try {
      return await locate(selector, text, exact);
    } catch (e) {
      if (Date.now() > until) throw e;
      await sleep(250);
    }
  }
}

/**
 * Glides the drawn cursor to (x, y). Headless Chrome doesn't paint CSS transitions in between, so the
 * cursor is moved in small steps (ease-in-out) and every step is a real repaint the recording picks up.
 */
async function moveTo(x: number, y: number, ms = 600) {
  const steps = Math.max(6, Math.round(ms / 40));
  const from = await js<{ x: number; y: number }>(`({ x: window.__cx ?? innerWidth * 0.6, y: window.__cy ?? innerHeight * 0.5 })`);
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const cx = from.x + (x - from.x) * e;
    const cy = from.y + (y - from.y) * e;
    await js(`(() => { window.__cx = ${cx}; window.__cy = ${cy}; const c = document.getElementById('demo-cursor'); if (c) { c.style.left = '${cx - 4}px'; c.style.top = '${cy - 3}px'; } })()`);
    await sleep(40);
  }
  await sleep(120);
}

/** A blue ripple at the click point, drawn frame by frame for the same reason. */
async function ripple(x: number, y: number) {
  await js(`(() => { const r = document.createElement('div'); r.id = 'demo-ripple'; Object.assign(r.style, { position: 'fixed', left: '${x - 18}px', top: '${y - 18}px', width: '36px', height: '36px', borderRadius: '50%', background: 'rgb(25,103,210)', opacity: '.4', zIndex: 2147483646, pointerEvents: 'none' }); document.body.appendChild(r); })()`);
  for (let i = 1; i <= 8; i++) {
    await js(`(() => { const r = document.getElementById('demo-ripple'); if (r) { r.style.transform = 'scale(${1 + i * 0.12})'; r.style.opacity = '${0.4 * (1 - i / 8)}'; } })()`);
    await sleep(35);
  }
  await js(`document.getElementById('demo-ripple')?.remove()`);
}

async function click(selector: string, text?: string, exact = false) {
  const { x, y } = await waitFor(selector, text, exact);
  await moveTo(x, y);
  await js(`(() => {
    const t = ${JSON.stringify(text ?? null)};
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .filter((e) => e.getBoundingClientRect().width > 0)
      .find((e) => t === null || ${exact ? "e.textContent.trim() === t" : "e.textContent.includes(t)"});
    el?.focus();
    el?.click();
  })()`);
  await ripple(x, y);
}

/** Same as click(), but fires the element's own click() — steadier for small header toggles on the phone layout. */
async function tap(selector: string) {
  const { x, y } = await waitFor(selector);
  await moveTo(x, y);
  await js(`[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getBoundingClientRect().width > 0)?.click()`);
  await ripple(x, y);
}

async function choose(selector: string, value: string) {
  const { x, y } = await waitFor(selector);
  await moveTo(x, y);
  await js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(300);
}

async function typeSlow(text: string, delay = 55) {
  for (const ch of text) {
    await cdp.send("Input.insertText", { text: ch });
    await sleep(delay);
  }
}

/** Scrolls the page in small eased steps (headless Chrome doesn't paint smooth-scroll frames in between). */
async function scrollTo(y: number, wait = 900) {
  const from = await js<number>("window.scrollY");
  const to = Math.max(0, Math.min(y, await js<number>("document.documentElement.scrollHeight - innerHeight")));
  const steps = Math.max(6, Math.round(Math.abs(to - from) / 40));
  for (let i = 1; i <= Math.min(steps, 24); i++) {
    const k = i / Math.min(steps, 24);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    await js(`window.scrollTo(0, ${from + (to - from) * e})`);
    await sleep(35);
  }
  await sleep(Math.max(0, wait - 24 * 35));
}

// ---------- API mocks: sample answers instead of Sheet/Gemini ----------
async function mockApi() {
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/*" }] });
  cdp.on("Fetch.requestPaused", async (p) => {
    const req = p.request as { url: string; method: string };
    const reply = async (status: number, body: unknown, delay = 0) => {
      if (delay) await sleep(delay);
      // the page may have moved on (next clip) before a slow reply: that request is gone, ignore it
      await cdp.send("Fetch.fulfillRequest", {
        requestId: p.requestId,
        responseCode: status,
        responseHeaders: [{ name: "content-type", value: "application/json" }],
        body: Buffer.from(JSON.stringify(body)).toString("base64"),
      }).catch(() => {});
    };
    const path = new URL(req.url).pathname;
    if (path === "/api/extract") return reply(200, EXTRACT_RESPONSE, 2400);
    // saves answer slowly on purpose: each clip ends while "กำลังบันทึก…" shows, before the app
    // navigates to "/" (which needs a real login)
    if (path === "/api/applications" && req.method === "POST") return reply(201, { id: "demo-new" }, 4000);
    if (path.startsWith("/api/applications/")) return reply(200, { ok: true }, 4000);
    if (path === "/api/updates") return reply(200, { changed: 1 });
    if (path === "/api/auth/session") return reply(200, { user: {} }); // no photo → the "no user" avatar
    await cdp.send("Fetch.continueRequest", { requestId: p.requestId }).catch(() => {});
  });
}

// ---------- recording ----------
type Frame = { t: number; jpg: Buffer };
async function record(segment: () => Promise<void>, maxWidth = 1920): Promise<Frame[]> {
  // Screencast: Chrome pushes a frame on every repaint (far faster than one screenshot after another at 2x).
  const frames: Frame[] = [];
  const start = Date.now();
  const onFrame = (p: Record<string, unknown>) => {
    frames.push({ t: Date.now() - start, jpg: Buffer.from(String(p.data), "base64") });
    cdp.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
  };
  cdp.on("Page.screencastFrame", onFrame);
  // frames are rendered at 2x and scaled down by Chrome to the clip's final width: sharp, and small enough to stream
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, everyNthFrame: 1, maxWidth, maxHeight: 2000 });
  await sleep(200);
  await segment();
  await sleep(300);
  await cdp.send("Page.stopScreencast");
  cdp.off("Page.screencastFrame", onFrame);
  if (process.env.DEBUG_FRAMES) console.log(`  raw frames: ${frames.length} in ${((Date.now() - start) / 1000).toFixed(1)}s`);
  return frames;
}

function encode(name: string, segments: Frame[][], width = 1600) {
  const dir = mkdtempSync(join(tmpdir(), "it-rec-"));
  let n = 0;
  for (const frames of segments) {
    if (!frames.length) continue;
    const end = frames[frames.length - 1].t;
    // resample to a steady FPS: for each tick, the latest captured frame
    for (let t = 0, i = 0; t <= end; t += 1000 / FPS) {
      while (i + 1 < frames.length && frames[i + 1].t <= t) i++;
      writeFileSync(join(dir, `f${String(n++).padStart(5, "0")}.jpg`), frames[i].jpg);
    }
  }
  const out = join("assets", `demo-${name}.webp`);
  // animated WebP: full colour (no 256-colour palette like GIF), so small UI text stays sharp
  const result = execFileSync(PYTHON, ["scripts/frames-to-webp.py", dir, out, String(width), String(1000 / FPS), "1500"], { encoding: "utf-8" });
  console.log(result.trim(), `(${n} frames recorded)`);
  // MP4 at the recorded size (1920px; the phone 780px): the sharpest option, and GitHub plays it with
  // controls once it is uploaded as an attachment (README videos must be github.com/user-attachments links)
  mkdirSync(join("assets", "video"), { recursive: true });
  const mp4 = join("assets", "video", `demo-${name}.mp4`);
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%05d.jpg"),
    "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2,tpad=stop_mode=clone:stop_duration=1.5,fps=30",
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-tune", "animation", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
  console.log(`${mp4}: ${Math.round(statSync(mp4).size / 1024)} KB`);
  rmSync(dir, { recursive: true, force: true });
}

// 2x pixel density (frames 2880px wide → streamed at 1920px: MP4 1920px, WebP 1600px, shown at ~900px), so small text stays crisp.
// Under this override Chrome's synthetic mouse events miss their targets, so clicks are done inside the
// page (element.click()) while the drawn cursor shows where they happen.
const desktop = () => cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: Number(process.env.DSF ?? 2), mobile: false });
const phone = () => cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

// ---------- the clips ----------
const CLIPS: Record<string, () => Promise<void>> = {
  async add() {
    await desktop();
    await goto("/demo/add-empty");
    const a = await record(async () => {
      await sleep(600);
      await click("#posting");
      await cdp.send("Input.insertText", { text: DEMO_POSTING_TEXT }); // pasted
      await sleep(1200);
      await click("button", "สรุปข้อมูล");
      await sleep(3400); // AI is "thinking", then the review form appears
      await scrollTo(420, 1800);
      await click("button", "บันทึกลง Sheet");
      await sleep(800);
    });
    await goto("/demo", 900);
    const b = await record(async () => {
      await sleep(2600);
    });
    encode("add", [a, b], 1600);
  },

  async extension() {
    await desktop();
    // a drawn Chrome window (tab strip, address bar, the pinned InternTracker button) around the real pages
    await goto("/demo/browser", 2500);
    const frame = "document.getElementById('page').contentWindow";
    const a = await record(async () => {
      await sleep(900);
      const { x, y } = await locate("#ext-button");
      await moveTo(x, y, 900);
      await sleep(500);
      await js(`document.getElementById('ext-tooltip').style.opacity = '1'`); // Chrome's hover tooltip
      await sleep(1100);
      await js(`document.getElementById('ext-tooltip').style.opacity = '0'`);
      await ripple(x, y);
      // what the extension does: open <app>/add?from=extension in a new tab next to the posting
      await js(`(() => {
        const posting = document.getElementById('tab-posting'), app = document.getElementById('tab-app');
        posting.dataset.active = 'false'; app.dataset.active = 'true'; app.style.display = 'flex';
        document.getElementById('omnibox').innerHTML = '<span style="color:#1f1f1f">intern-tracker-six-beta.vercel.app</span><span style="color:#5f6368">/add?from=extension</span>';
        document.getElementById('page').src = '/demo/add-empty?from=extension';
      })()`);
      // …and hand the page's text over once the add page is up
      for (let i = 0; i < 40; i++) {
        await sleep(150);
        if (await js<boolean>(`!!${frame}.document.querySelector('#posting')`)) break;
      }
      await sleep(400);
      await js(`(() => { const w = ${frame}; const p = ${JSON.stringify({ text: DEMO_POSTING_TEXT, url: POSTING_URL, title: "Robotics Software Intern | Nova Robotics Careers" })}; w.__internTrackerPosting = p; w.dispatchEvent(new w.CustomEvent('interntracker:posting', { detail: p })); })()`);
      await moveTo(1300, 600, 700);
      await sleep(3800); // AI is "thinking", then the review form fills in
      // scroll the page inside the window, in steps (see scrollTo)
      for (let i = 1; i <= 24; i++) {
        const k = i / 24;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        await js(`${frame}.scrollTo(0, ${260 * e})`);
        await sleep(35);
      }
      await sleep(2200);
    });
    encode("extension", [a]);
  },

  async dashboard() {
    await desktop();
    await goto("/demo");
    const a = await record(async () => {
      await sleep(900);
      await click('[aria-label^="รับทราบอัปเดตจาก Lanna AI"]');
      await sleep(1300);
      await click("button", "เลิกทำ");
      await sleep(1200);
      await click('[aria-label="กรองตามสถานะ"] button', "Interviewed", true);
      await sleep(1300);
      await click('[aria-label="กรองตามสถานะ"] button', "ยังไม่สมัคร", true);
      await sleep(1300);
      await choose("select", "Co-op");
      await sleep(1400);
      await choose("select", "all");
      await click('[aria-label="กรองตามสถานะ"] button', "ทั้งหมด", true);
      await sleep(1200);
      await scrollTo(0, 1200);
    });
    encode("dashboard", [a], 1600);
  },

  async edit() {
    await desktop();
    await goto("/demo/edit");
    const a = await record(async () => {
      await sleep(800);
      await choose('select[name="status"]', "Offered");
      await sleep(1500); // the chip next to the title follows the dropdown
      await click('input[name="interviewAt"]');
      await sleep(400);
      await click("button", "ลบ", true);
      await sleep(2200);
      await click("button", "ไม่ลบ", true);
      await sleep(900);
      await click('button[type="submit"]', "บันทึก");
      await sleep(800);
    });
    encode("edit", [a], 1600);
  },

  async mobile() {
    await phone();
    await goto("/demo");
    const a = await record(async () => {
      await sleep(900);
      await scrollTo(700, 1500);
      await scrollTo(1500, 1500);
      await scrollTo(0, 2000); // let the smooth scroll finish before aiming at the header
      await tap('[aria-label="เปิดเมนู"]');
      await sleep(1600);
      await tap('[aria-label="ปิดเมนู"]');
      await sleep(1200);
    });
    encode("mobile", [a], 780);
  },
};

async function main() {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CLIPS);
  mkdirSync("assets", { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "it-chrome-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--disable-gpu", "--force-device-scale-factor=2", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
  try {
    let pages: { type: string; webSocketDebuggerUrl: string }[] = [];
    for (let i = 0; i < 50 && !pages.length; i++) {
      await sleep(200);
      pages = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => []);
      pages = pages.filter((p) => p.type === "page");
    }
    cdp = await CDP.connect(pages[0].webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await mockApi();
    for (const name of wanted) {
      if (!CLIPS[name]) throw new Error(`unknown clip ${name}`);
      try {
        await CLIPS[name]();
      } catch (e) {
        // keep what was on screen when a step failed, to see why
        const { data } = await cdp.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
        writeFileSync(join(tmpdir(), `record-demos-failed-${name}.png`), Buffer.from(data, "base64"));
        console.error(`clip "${name}" failed; screenshot: ${join(tmpdir(), `record-demos-failed-${name}.png`)}`);
        throw e;
      }
    }
  } finally {
    cdp?.close();
    chrome.kill();
    await sleep(500);
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
