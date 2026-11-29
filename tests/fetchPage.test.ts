import { describe, expect, it } from "vitest";
import { fetchPageText, MIN_TEXT_LENGTH } from "@/lib/fetchPage";

const html = (body: string, title = "Posting") => `<!doctype html><html><head><title>${title}</title></head><body>${body}</body></html>`;
const fakeFetch = (status: number, body: string) => async () => new Response(body, { status, headers: { "content-type": "text/html" } });
const longText = "รับสมัครนักศึกษาฝึกงาน AI Engineer Intern คุณสมบัติ ปี 3-4 วิศวกรรมคอมพิวเตอร์ ".repeat(10);

describe("fetchPageText", () => {
  it("rejects non-http urls without fetching", async () => {
    let called = false;
    const r = await fetchPageText("file:///etc/passwd", async () => { called = true; return new Response(""); });
    expect(r).toEqual({ ok: false, reason: "invalid_url" });
    expect(called).toBe(false);
  });

  it("refuses internal addresses (SSRF guard)", async () => {
    for (const u of ["http://localhost:3000/x", "http://127.0.0.1/", "http://169.254.169.254/latest", "http://10.0.0.5/", "http://192.168.1.1/", "http://[::1]/"]) {
      expect(await fetchPageText(u, fakeFetch(200, html(longText)))).toEqual({ ok: false, reason: "invalid_url" });
    }
  });

  it("returns fetch_failed on HTTP error", async () => {
    expect(await fetchPageText("https://x.test/a", fakeFetch(404, html(longText)))).toEqual({ ok: false, reason: "fetch_failed" });
  });

  it("returns fetch_failed when fetch throws", async () => {
    const r = await fetchPageText("https://x.test/a", async () => { throw new Error("network"); });
    expect(r).toEqual({ ok: false, reason: "fetch_failed" });
  });

  it("detects a short login wall", async () => {
    const r = await fetchPageText("https://x.test/a", fakeFetch(200, html("<h1>Sign in to continue</h1><button>Log in</button>")));
    expect(r).toEqual({ ok: false, reason: "login_wall" });
  });

  it("returns too_short for a short page without login words", async () => {
    expect(await fetchPageText("https://x.test/a", fakeFetch(200, html("<p>Loading…</p>")))).toEqual({ ok: false, reason: "too_short" });
  });

  it("keeps sections a main-article extractor would drop, but not scripts, nav or footer", async () => {
    const page = html(
      `<nav>HOME CAREERS CONTACT</nav>
       <section><h1>Co-operative Education Program</h1><h3>1. Application Period</h3><div>Batch 1: November - December</div></section>
       <article><p>${longText}</p></article>
       <script>var secret = 1;</script><footer>© footer text</footer>`,
    );
    const r = await fetchPageText("https://x.test/coop", fakeFetch(200, page));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.text).toContain("Batch 1: November - December");
      expect(r.text).toContain("Co-operative Education Program");
      expect(r.text).not.toContain("var secret");
      expect(r.text).not.toContain("HOME CAREERS");
      expect(r.text).not.toContain("footer text");
    }
  });

  it("appends apply links with absolute URLs (buttons often have no text)", async () => {
    const page = html(`<p>${longText}</p>
      <a href="http://line.me/ti/p/@scgcareer"><img src="apply.png" alt="Apply for internship"></a>
      <a href="/jobs/apply">สมัครงาน</a>
      <a href="mailto:hr@x.test">อีเมล</a>
      <a href="/about">About us</a>`);
    const r = await fetchPageText("https://x.test/coop", fakeFetch(200, page));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.text).toContain("Apply for internship -> http://line.me/ti/p/@scgcareer");
      expect(r.text).toContain("สมัครงาน -> https://x.test/jobs/apply");
      expect(r.text).toContain("-> mailto:hr@x.test");
      expect(r.text).not.toContain("/about");
    }
  });

  it("extracts readable text from an article page", async () => {
    const r = await fetchPageText("https://x.test/a", fakeFetch(200, html(`<nav>menu</nav><article><h1>AI Intern</h1><p>${longText}</p></article>`, "AI Intern | Co")));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.text).toContain("AI Engineer Intern");
      expect(r.text.length).toBeGreaterThanOrEqual(MIN_TEXT_LENGTH);
      expect(r.title).toContain("AI Intern");
    }
  });
});
