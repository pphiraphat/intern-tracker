// InternTracker extension — click the toolbar button on a posting page:
//   1. read that tab's text, URL and title (activeTab: only the tab you clicked, only when you click)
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

/** Runs inside the posting page. Selected text wins (if you selected the posting part on purpose). */
function grabPage() {
  const selection = String(window.getSelection() || "").trim();
  const text = selection.length > 200 ? selection : (document.body && document.body.innerText) || "";
  // apply links help the AI pick the channel (LINE, Google Form, company site)
  const links = Array.from(document.querySelectorAll("a[href]"))
    .filter((a) => /apply|สมัคร|line\.me|lin\.ee|forms\.gle|docs\.google\.com\/forms/i.test(`${a.textContent} ${a.href}`))
    .slice(0, 20)
    .map((a) => `${(a.textContent || "").trim().slice(0, 60) || "link"} -> ${a.href}`);
  const full = links.length ? `${text}\n\nApply links:\n${links.join("\n")}` : text;
  return { text: full.slice(0, 50000), url: location.href, title: document.title };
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
