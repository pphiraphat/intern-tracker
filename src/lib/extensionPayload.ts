// What the Chrome extension hands to the add page: the posting page's text, URL and title.
// The extension opens /add?from=extension and puts the payload on the page (window variable + event),
// so it never travels in a URL (no length limit, nothing in browser history or server logs).
// The page treats it like pasted text: it fills the box and summarizes; nothing is saved without review.

export const EXTENSION_EVENT = "interntracker:posting";
export const EXTENSION_GLOBAL = "__internTrackerPosting";
export const MAX_EXTENSION_TEXT = 50_000;

export type ExtensionPosting = { text: string; url: string | null; title: string | null };

export function parseExtensionPayload(value: unknown): ExtensionPosting | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.text !== "string") return null;
  const text = v.text.trim().slice(0, MAX_EXTENSION_TEXT);
  if (!text) return null;
  const url = typeof v.url === "string" && /^https?:\/\//i.test(v.url.trim()) ? v.url.trim() : null;
  const title = typeof v.title === "string" && v.title.trim() ? v.title.trim().slice(0, 300) : null;
  return { text, url, title };
}
