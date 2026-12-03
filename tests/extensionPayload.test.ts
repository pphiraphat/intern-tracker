import { describe, expect, it } from "vitest";
import { parseExtensionPayload } from "@/lib/extensionPayload";

const text = "Data Analyst Intern — requirements ... ".repeat(5);

describe("parseExtensionPayload", () => {
  it("accepts text with an http(s) page url and title", () => {
    expect(parseExtensionPayload({ text, url: "https://www.linkedin.com/jobs/view/1", title: "Intern | LinkedIn" })).toEqual({
      text: text.trim(), url: "https://www.linkedin.com/jobs/view/1", title: "Intern | LinkedIn",
    });
  });
  it("drops a non-http url and trims an overlong title and text", () => {
    const r = parseExtensionPayload({ text: "x".repeat(60_000), url: "javascript:alert(1)", title: "t".repeat(500) })!;
    expect(r.url).toBeNull();
    expect(r.title).toHaveLength(300);
    expect(r.text).toHaveLength(50_000);
  });
  it("keeps a supported post image, drops a bad one but keeps the text", () => {
    const image = { mimeType: "image/jpeg", data: "QUJD" };
    expect(parseExtensionPayload({ text, image })?.image).toEqual(image);
    expect(parseExtensionPayload({ text, image: { mimeType: "image/svg+xml", data: "QUJD" } })).toEqual({ text: text.trim(), url: null, title: null });
    expect(parseExtensionPayload({ text, image: { mimeType: "image/png", data: "not base64!" } })?.image).toBeUndefined();
    expect(parseExtensionPayload({ text, image: { mimeType: "image/png", data: "A".repeat(5_600_001) } })?.image).toBeUndefined();
  });
  it("rejects anything that is not a usable posting", () => {
    expect(parseExtensionPayload(null)).toBeNull();
    expect(parseExtensionPayload({ text: "   " })).toBeNull();
    expect(parseExtensionPayload({ text: 42 })).toBeNull();
    expect(parseExtensionPayload("text")).toBeNull();
  });
});
