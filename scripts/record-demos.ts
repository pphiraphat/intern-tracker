// Records the README demo clips (assets/demo-*.gif) from the real UI, using the dev-only /demo pages.
// Drives headless Chrome over the DevTools Protocol (no extra packages): moves a visible cursor, clicks,
// types, and answers the app's API calls with sample data, so no Google Sheet, Gemini or login is used.
//
// Usage (dev server running on :3000, ideally with devIndicators off so the "N" button is hidden):
//   npx tsx scripts/record-demos.ts            # all clips
//   npx tsx scripts/record-demos.ts add edit   # some clips
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { DEMO_EXTRACTION, DEMO_POSTING_TEXT } from "../src/app/demo/sampleData";
import { mapExtractionToApplication } from "../src/lib/mapExtraction";

const BASE = "http://localhost:3000";
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const PORT = 9333;
const FPS = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const POSTING_URL = "https://careers.nova-robotics.example/robotics-intern";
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
  Object.assign(c.style, { position: 'fixed', left: (window.__cx ?? innerWidth * 0.6) + 'px', top: (window.__cy ?? innerHeight * 0.5) + 'px', zIndex: 2147483647, pointerEvents: 'none', transition: 'left .55s cubic-bezier(.4,0,.2,1), top .55s cubic-bezier(.4,0,.2,1)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' });
  document.documentElement.appendChild(c);
})()`;

async function goto(path: string, settle = 1200) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url: BASE + path });
  await loaded;
  await sleep(settle);
  await js(CURSOR);
}

/** Centre of the first element matching the selector (and, optionally, whose text equals/contains `text`). */
async function locate(selector: string, text?: string, exact = false) {
  const p = await js<{ x: number; y: number } | null>(`(async () => {
    // only elements actually on screen (e.g. the desktop and phone headers both have an account button)
    const all = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const t = ${JSON.stringify(text ?? null)};
    const el = t === null ? all[0] : all.find((e) => ${exact ? "e.textContent.trim() === t" : "e.textContent.includes(t)"});
    if (!el) return null;
    const r0 = el.getBoundingClientRect();
    if (r0.top < 80 || r0.bottom > innerHeight - 40) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await new Promise((r) => setTimeout(r, 700)); }
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!p) throw new Error(`not found: ${selector} ${text ?? ""}`);
  return p;
}

async function moveTo(x: number, y: number) {
  await js(`(() => { window.__cx = ${x}; window.__cy = ${y}; const c = document.getElementById('demo-cursor'); if (c) { c.style.left = '${x - 4}px'; c.style.top = '${y - 3}px'; } })()`);
  await sleep(650);
}

async function click(selector: string, text?: string, exact = false) {
  const { x, y } = await locate(selector, text, exact);
  await moveTo(x, y);
  await js(`(() => { const r = document.createElement('div'); Object.assign(r.style, { position: 'fixed', left: '${x - 18}px', top: '${y - 18}px', width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(25,103,210,.35)', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .45s, opacity .45s' }); document.body.appendChild(r); requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; }); setTimeout(() => r.remove(), 500); })()`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await cdp.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  }
  await sleep(250);
}

/** Same as click(), but fires the element's own click() — steadier for small header toggles on the phone layout. */
async function tap(selector: string) {
  const { x, y } = await locate(selector);
  await moveTo(x, y);
  await js(`(() => { const r = document.createElement('div'); Object.assign(r.style, { position: 'fixed', left: '${x - 18}px', top: '${y - 18}px', width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(25,103,210,.35)', zIndex: 2147483646, pointerEvents: 'none', transition: 'transform .45s, opacity .45s' }); document.body.appendChild(r); requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; }); setTimeout(() => r.remove(), 500); [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getBoundingClientRect().width > 0)?.click(); })()`);
  await sleep(250);
}

async function choose(selector: string, value: string) {
  const { x, y } = await locate(selector);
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

async function scrollTo(y: number, wait = 900) {
  await js(`window.scrollTo({ top: ${y}, behavior: 'smooth' })`);
  await sleep(wait);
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
async function record(segment: () => Promise<void>): Promise<Frame[]> {
  const frames: Frame[] = [];
  let on = true;
  const loop = (async () => {
    const start = Date.now();
    while (on) {
      const t0 = Date.now();
      const { data } = await cdp.send<{ data: string }>("Page.captureScreenshot", { format: "jpeg", quality: 88 });
      frames.push({ t: t0 - start, jpg: Buffer.from(data, "base64") });
      const dt = Date.now() - t0;
      if (dt < 1000 / FPS) await sleep(1000 / FPS - dt);
    }
  })();
  await segment();
  on = false;
  await loop;
  return frames;
}

function encode(name: string, segments: Frame[][], width: number) {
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
  const out = join("assets", `demo-${name}.gif`);
  execFileSync(FFMPEG, [
    "-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%05d.jpg"),
    "-vf", `scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=256[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle`,
    "-loop", "0", out,
  ]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`${out}: ${n} frames (${(n / FPS).toFixed(1)}s)`);
}

const desktop = () => cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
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
    encode("add", [a, b], 1100);
  },

  async extension() {
    await desktop();
    await goto("/demo/posting");
    const a = await record(async () => {
      await sleep(700);
      // the extension's toolbar button (drawn on the page: a headless browser has no toolbar)
      await js(`(() => { const b = document.createElement('div'); b.id = 'fake-ext'; b.innerHTML = '<img src="/icon.svg" width="22" height="22"> <span>InternTracker — เพิ่มประกาศนี้</span>'; Object.assign(b.style, { position: 'fixed', right: '18px', top: '64px', display: 'flex', gap: '8px', alignItems: 'center', background: '#fff', color: '#0b0b0c', font: '500 13px system-ui', padding: '8px 14px', borderRadius: '999px', boxShadow: '0 6px 24px rgba(0,0,0,.18)', zIndex: 2147483000 }); document.body.appendChild(b); })()`);
      await sleep(900);
      await click("#fake-ext");
      await sleep(600);
    });
    await goto("/demo/add-empty?from=extension", 600);
    const b = await record(async () => {
      await js(`(() => { const p = ${JSON.stringify({ text: DEMO_POSTING_TEXT, url: POSTING_URL, title: "Robotics Software Intern | Nova Robotics Careers" })}; window.__internTrackerPosting = p; window.dispatchEvent(new CustomEvent('interntracker:posting', { detail: p })); })()`);
      await sleep(4200);
      await scrollTo(380, 2200);
    });
    encode("extension", [a, b], 1100);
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
    encode("dashboard", [a], 1100);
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
    encode("edit", [a], 1100);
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
    encode("mobile", [a], 420);
  },
};

async function main() {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CLIPS);
  mkdirSync("assets", { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "it-chrome-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--disable-gpu", "about:blank"], { stdio: "ignore" });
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
      await CLIPS[name]();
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
