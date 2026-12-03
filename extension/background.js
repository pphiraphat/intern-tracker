// InternTracker extension — click the toolbar button on a posting page:
//   1. read that tab's text, URL and title, plus the post's main picture if it has one (a poster often
//      holds the dates the text leaves out) (activeTab: only the tab you clicked, only when you click)
//   2. open <your app>/add?from=extension in a new tab
//   3. once that tab shows the add page (after login if needed), hand the posting over to the page
// The posting is kept in session storage (memory, cleared when Chrome closes) while it waits, so the
// hand-over survives the service worker going to sleep during a login. It never goes into a URL.

const EVENT = "interntracker:posting"; // same as src/lib/extensionPayload.ts
const GLOBAL = "__internTrackerPosting";
const PENDING_TTL_MS = 10 * 60 * 1000;
/** Used until another address is saved in the options page. */
const DEFAULT_APP_URL = "https://intern-tracker-six-beta.vercel.app";

chrome.action.onClicked.addListener(async (tab) => {
  const { appUrl = DEFAULT_APP_URL } = await chrome.storage.sync.get("appUrl");
  if (!appUrl) {
    chrome.runtime.openOptionsPage();
    return;
  }
  if (!tab.id || !/^https?:/.test(tab.url || "")) {
    flash(tab.id, "×", "เปิดหน้าประกาศ (http/https) ก่อนกดปุ่ม");
    return;
  }

  let posting;
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: grabPage });
    posting = result;
  } catch (e) {
    flash(tab.id, "×", "อ่านหน้านี้ไม่ได้ — คัดลอกข้อความไปวางเองแทน");
    return;
  }
  if (!posting || !posting.text || posting.text.trim().length < 20) {
    flash(tab.id, "×", "หน้านี้แทบไม่มีข้อความ");
    return;
  }
  // the picture is a bonus: if it can't be read, the text still goes
  const found = posting.image;
  delete posting.image;
  try {
    const image = await postImage(found, tab.windowId);
    if (image) posting.image = image;
  } catch (e) {}

  const appTab = await chrome.tabs.create({ url: `${appUrl}/add?from=extension`, index: tab.index + 1 });
  await chrome.storage.session.set({ [`pending:${appTab.id}`]: { posting, appUrl, at: Date.now() } });
});

// Registered at the top level so it still fires after the service worker wakes up again.
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete" || !tab.url) return;
  const key = `pending:${tabId}`;
  const { [key]: pending } = await chrome.storage.session.get(key);
  if (!pending) return;
  if (Date.now() - pending.at > PENDING_TTL_MS) {
    await chrome.storage.session.remove(key);
    return;
  }
  const url = new URL(tab.url);
  // only ever hand the posting to the configured InternTracker site, and only on its add page
  if (url.origin !== new URL(pending.appUrl).origin || url.pathname !== "/add") return; // e.g. still on /login
  await chrome.storage.session.remove(key);
  await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: (posting, globalName, eventName) => {
      window[globalName] = posting; // read on mount if the page is not listening yet
      window.dispatchEvent(new CustomEvent(eventName, { detail: posting }));
    },
    args: [pending.posting, GLOBAL, EVENT],
  });
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(`pending:${tabId}`));

const MAX_IMAGE_EDGE = 2000; // same as an image attached on the add page (lib/imageUpload.ts)
const MAX_IMAGE_BASE64 = 4_000_000;

/**
 * The post's picture as a JPEG (long edge ≤ 2000px), or null. grabPage found it: either its bytes (when the
 * image host lets the page read them) or only where it sits on screen — then it is cut out of a capture of
 * the visible tab (activeTab allows that, so no access to image hosts such as fbcdn.net is needed).
 */
async function postImage(found, windowId) {
  if (!found) return null;
  let blob = null;
  if (found.data) {
    blob = await (await fetch(`data:${found.type};base64,${found.data}`)).blob();
  } else if (found.rect) {
    const shot = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
    const page = await createImageBitmap(await (await fetch(shot)).blob());
    const k = page.width / found.viewportWidth; // screen pixels per CSS pixel
    const { x, y, width, height } = found.rect;
    const crop = new OffscreenCanvas(Math.round(width * k), Math.round(height * k));
    crop.getContext("2d").drawImage(page, x * k, y * k, width * k, height * k, 0, 0, crop.width, crop.height);
    blob = await crop.convertToBlob({ type: "image/png" });
  }
  if (!blob) return null;
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent areas become white, not black, in JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const data = btoa(binary);
  return data.length <= MAX_IMAGE_BASE64 ? { mimeType: "image/jpeg", data } : null;
}

/** Runs inside the posting page. Selected text wins (if you selected the posting part on purpose). */
async function grabPage() {
  const selection = String(window.getSelection() || "").trim();
  // The posting itself, not the whole page: feeds (LinkedIn) hold many posts plus menus and ads.
  // Order: what you selected → known posting containers → the page's main area → whole body.
  // the elements the text actually came from — apply links are taken only from these, so links of
  // other jobs on the page ("Similar jobs" Apply buttons, ads) do not mislead the AI
  const used = new Set();
  const pick = (sel, min = 80, record = true) => {
    const el = document.querySelector(sel);
    const t = el && el.innerText ? el.innerText.trim() : "";
    if (t.length < min) return "";
    if (record) used.add(el);
    return t;
  };
  const isLinkedInPost = /linkedin\.com\/(posts|feed\/update)\//.test(location.href);
  // Class names change often; the "About the job" heading does not. Take the job title (h1) and the
  // smallest block around that heading that holds the description.
  const aboutJob = () => {
    const heading = Array.from(document.querySelectorAll("h1,h2,h3")).find((h) =>
      /^(about the job|เกี่ยวกับงาน|job description|รายละเอียดงาน)$/i.test((h.innerText || "").trim()),
    );
    if (!heading) return "";
    let box = heading.parentElement;
    for (let i = 0; i < 4 && box && (box.innerText || "").trim().length < 300; i++) box = box.parentElement;
    const body = box ? box.innerText.trim() : "";
    if (body.length < 80) return "";
    used.add(box);
    const title = (document.querySelector("h1") || {}).innerText || "";
    return title && !body.startsWith(title.trim()) ? `${title.trim()}\n\n${body}` : body;
  };
  // A post opened on top of another page (Facebook: a post clicked in the feed or in "Saved") is a dialog;
  // the URL is the post's, but main/body still hold the page behind it (many other posts). Take the dialog.
  // Only on Facebook or when the dialog holds a post (an article), so cookie/consent dialogs are never picked.
  const openPost = () => {
    const dialogs = Array.from(document.querySelectorAll("[role='dialog']")).filter((d) => d.getClientRects().length && d.innerText);
    const top = dialogs[dialogs.length - 1];
    if (!top || !(/(^|\.)facebook\.com$/.test(location.hostname) || top.querySelector("[role='article'], article"))) return "";
    const t = top.innerText.trim();
    if (t.length < 80) return "";
    used.add(top);
    return t;
  };
  const both = (a, b) => [pick(a), pick(b, 1)].filter(Boolean).join("\n\n");
  let text =
    (selection.length >= 30 && selection) ||
    openPost() ||
    aboutJob() ||
    // LinkedIn job page seen without logging in
    (pick(".show-more-less-html__markup") && both(".top-card-layout__entity-info", ".show-more-less-html__markup")) ||
    // LinkedIn job page: top card (company/title) + description
    [pick(".job-details-jobs-unified-top-card__container--two-pane, .jobs-unified-top-card"), pick(".jobs-description, #job-details")].filter(Boolean).join("\n\n") ||
    // LinkedIn single post page: the first post only (comments/others below are not included)
    (isLinkedInPost && pick(".feed-shared-update-v2__description, .update-components-text, .feed-shared-update-v2")) ||
    // JobsDB and most job boards / company sites
    pick("[data-automation='jobAdDetails']") ||
    pick("main article") ||
    pick("article") ||
    pick("main, [role='main']") ||
    pick("body", 1) ||
    "";
  if (text && text === selection) {
    const range = window.getSelection().rangeCount ? window.getSelection().getRangeAt(0) : null;
    const node = range && range.commonAncestorContainer;
    if (node) used.add(node.nodeType === 1 ? node : node.parentElement);
  }
  if (text !== selection) {
    // Job title + company from the page header when the chosen block lacks them (e.g. JobsDB's details box)
    const header = [
      pick("[data-automation='job-detail-title'], h1", 2, false),
      pick("[data-automation='advertiser-name']", 2, false),
    ].filter((h) => h && !text.includes(h));
    if (header.length) text = `${header.join("\n")}\n\n${text}`;
    // Drop "similar jobs / other jobs from this company" lists that follow the posting
    const tail = text.search(/\n(similar jobs|people also viewed|jobs you may be interested in|more jobs from|งานที่คล้ายกัน|งานที่น่าสนใจ|หางานทั้งหมดของบริษัทนี้|ตำแหน่งงานอื่น\s*(ๆ)?\s*ของบริษัท|งานอื่น\s*(ๆ)?\s*ของบริษัท)/i);
    if (tail > 200) text = text.slice(0, tail);
  }
  // apply links help the AI pick the channel (LINE, Google Form, company site)
  const APPLY = /apply|สมัคร|line\.me|lin\.ee|forms\.gle|docs\.google\.com\/forms/i;
  const CHANNEL = /line\.me|lin\.ee|forms\.gle|docs\.google\.com\/forms/i; // a specific channel, never another job's "Apply"
  const scopes = used.size ? Array.from(used).filter(Boolean) : [document];
  const inScope = Array.from(new Set(scopes.flatMap((root) => Array.from(root.querySelectorAll("a[href]"))))).filter((a) => APPLY.test(`${a.textContent} ${a.href}`));
  // nothing in the posting itself (e.g. the LINE link sits in the page footer) → LINE/Google Form links from the page
  const anchors = inScope.length ? inScope : Array.from(document.querySelectorAll("a[href]")).filter((a) => CHANNEL.test(a.href));
  const links = anchors
    .slice(0, 20)
    .map((a) => {
      // Facebook/LinkedIn wrap outside links in a redirect (l.facebook.com/l.php?u=…, linkedin.com/redir?url=…)
      let href = a.href;
      try {
        const u = new URL(href);
        const real = /(^|\.)facebook\.com$/.test(u.hostname) ? u.searchParams.get("u") : /linkedin\.com$/.test(u.hostname) ? u.searchParams.get("url") : null;
        if (real && /^https?:\/\//.test(real)) href = real;
      } catch (e) {}
      return `${(a.textContent || "").trim().slice(0, 60) || "link"} -> ${href}`;
    });
  const full = links.length ? `${text}\n\nApply links:\n${links.join("\n")}` : text;

  // The post's main picture: the largest image shown inside the part the text came from (never the whole
  // page, so ads and other posts are left out). Avatars, icons and emoji are too small to count.
  let image = null;
  const pics = scopes
    .filter((root) => root !== document)
    .flatMap((root) => Array.from(root.querySelectorAll("img")))
    .map((img) => ({ img, r: img.getBoundingClientRect() }))
    .filter(({ img, r }) => r.width >= 200 && r.height >= 200 && (img.naturalWidth || 0) >= 300 && img.currentSrc)
    .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
  if (pics.length) {
    const { img, r } = pics[0];
    try {
      // its bytes, when the image host lets the page read them (CORS)
      const res = await fetch(img.currentSrc, { credentials: "omit" });
      const blob = res.ok ? await res.blob() : null;
      if (blob && blob.type.startsWith("image/") && blob.size < 8_000_000) {
        const data = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ""));
          fr.onerror = () => reject(fr.error);
          fr.readAsDataURL(blob);
        });
        image = { type: blob.type, data };
      }
    } catch (e) {}
    // otherwise where it is on screen (the extension cuts it out of a capture of the tab)
    if (!image) {
      const x = Math.max(0, r.left);
      const y = Math.max(0, r.top);
      const width = Math.min(innerWidth, r.right) - x;
      const height = Math.min(innerHeight, r.bottom) - y;
      if (width >= 200 && height >= 200) image = { rect: { x, y, width, height }, viewportWidth: innerWidth };
    }
  }
  return { text: full.slice(0, 50000), url: location.href, title: document.title, image };
}

function flash(tabId, badge, title) {
  if (!tabId) return;
  chrome.action.setBadgeBackgroundColor({ color: "#b3261e", tabId });
  chrome.action.setBadgeText({ text: badge, tabId });
  chrome.action.setTitle({ title, tabId });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: "", tabId });
    chrome.action.setTitle({ title: "เพิ่มประกาศนี้ใน InternTracker", tabId });
  }, 4000);
}
