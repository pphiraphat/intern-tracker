// Fetches a job-posting URL and turns the page into plain text for the AI.
// Uses the whole page body (minus scripts, menus and footer) — not just one "main article" block,
// which dropped sections like "Application Period" on real career pages. Apply buttons are often
// images or icons with a link, so their URLs are listed separately at the end.
// If the page is a login wall or almost empty (JS-only sites), we say so instead of
// sending junk to Gemini — the user is told to paste the text instead.
import { parseHTML } from "linkedom";

export const MIN_TEXT_LENGTH = 300;
export const FETCH_TIMEOUT_MS = 10_000;
export const LOGIN_MARKERS = ["sign in", "log in", "login", "เข้าสู่ระบบ", "join now"];
const MAX_TEXT_LENGTH = 50_000;
const MAX_LINKS = 10;
const REMOVE = "script, style, noscript, svg, template, iframe, nav, footer";
const BLOCKS = "p, div, section, article, header, main, aside, li, tr, h1, h2, h3, h4, h5, h6, dt, dd, blockquote, pre, table";
const APPLY_LINK = /apply|สมัคร|register|line\.me|lin\.ee|forms\.gle|docs\.google\.com\/forms|mailto:/i;

export type FetchResult =
  | { ok: true; text: string; title: string }
  | { ok: false; reason: "invalid_url" | "fetch_failed" | "too_short" | "login_wall" };

export async function fetchPageText(url: string, fetchImpl: typeof fetch = fetch): Promise<FetchResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { ok: false, reason: "invalid_url" };
  if (isInternalHost(parsed.hostname)) return { ok: false, reason: "invalid_url" };

  let html: string;
  try {
    const res = await fetchImpl(parsed.toString(), {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": "Mozilla/5.0 (InternTracker; personal use)", "accept-language": "th,en;q=0.8" },
      redirect: "follow",
    });
    if (!res.ok) return { ok: false, reason: "fetch_failed" };
    html = await res.text();
  } catch {
    return { ok: false, reason: "fetch_failed" };
  }

  const { document } = parseHTML(html);
  const title = document.title?.trim() ?? "";
  const links = applyLinks(document, parsed);

  document.querySelectorAll(REMOVE).forEach((el) => el.remove());
  document.querySelectorAll("br").forEach((br) => br.replaceWith(document.createTextNode("\n")));
  document.querySelectorAll(BLOCKS).forEach((el) => el.append(document.createTextNode("\n")));
  const text = normalize(document.body?.textContent ?? "").slice(0, MAX_TEXT_LENGTH);

  if (text.length < MIN_TEXT_LENGTH) {
    const lower = text.toLowerCase();
    return { ok: false, reason: LOGIN_MARKERS.some((m) => lower.includes(m)) ? "login_wall" : "too_short" };
  }
  const linkBlock = links.length ? `\n\nลิงก์สมัครบนหน้า (apply links):\n${links.map((l) => `- ${l}`).join("\n")}` : "";
  return { ok: true, text: text + linkBlock, title };
}

/** "label -> absolute url" for links that look like ways to apply (buttons are often images with alt text). */
function applyLinks(document: { querySelectorAll: (s: string) => Iterable<Element> }, base: URL): string[] {
  const out = new Set<string>();
  for (const a of document.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    const label = (a.textContent?.trim() || a.querySelector("img[alt]")?.getAttribute("alt") || a.getAttribute("aria-label") || a.getAttribute("title") || "")
      .replace(/\s+/g, " ")
      .slice(0, 60);
    if (!APPLY_LINK.test(`${label} ${href}`)) continue;
    let abs: string;
    try {
      abs = new URL(href, base).toString();
    } catch {
      continue;
    }
    out.add(`${label} -> ${abs}`.trim());
    if (out.size >= MAX_LINKS) break;
  }
  return [...out];
}

/** Blocks literal internal hosts so a pasted URL can't make the server probe its own network. */
function isInternalHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h === "::1" || h === "0.0.0.0") return true;
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m) return h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function normalize(s: string): string {
  return s.replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
