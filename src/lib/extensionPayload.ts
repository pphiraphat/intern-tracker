// What the Chrome extension hands to the add page: the posting page's text, URL and title, plus the post's
// main picture when it has one (a poster often holds the dates the text leaves out).
// The extension opens /add?from=extension and puts the payload on the page (window variable + event),
// so it never travels in a URL (no length limit, nothing in browser history or server logs).
// The page treats it like pasted text: it fills the box and summarizes; nothing is saved without review.

export const EXTENSION_EVENT = "interntracker:posting";
export const EXTENSION_GLOBAL = "__internTrackerPosting";
export const MAX_EXTENSION_TEXT = 50_000;

/** base64 length the server accepts (same cap as an attached image: ~4 MB of image) */
export const MAX_EXTENSION_IMAGE = 5_600_000;
const EXTENSION_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type ExtensionImage = { mimeType: string; data: string };
export type ExtensionPosting = { text: string; url: string | null; title: string | null; image?: ExtensionImage };

/** The picture, if it is a supported type and small enough; anything else is dropped (the text still works). */
function parseImage(value: unknown): ExtensionImage | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v.mimeType !== "string" || !EXTENSION_IMAGE_TYPES.includes(v.mimeType)) return undefined;
  if (typeof v.data !== "string" || !v.data || v.data.length > MAX_EXTENSION_IMAGE || !/^[A-Za-z0-9+/]+=*$/.test(v.data)) return undefined;
  return { mimeType: v.mimeType, data: v.data };
}

export function parseExtensionPayload(value: unknown): ExtensionPosting | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.text !== "string") return null;
  const text = v.text.trim().slice(0, MAX_EXTENSION_TEXT);
  if (!text) return null;
  const url = typeof v.url === "string" && /^https?:\/\//i.test(v.url.trim()) ? v.url.trim() : null;
  const title = typeof v.title === "string" && v.title.trim() ? v.title.trim().slice(0, 300) : null;
  const image = parseImage(v.image);
  return image ? { text, url, title, image } : { text, url, title };
}
