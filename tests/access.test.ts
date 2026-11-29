import { describe, expect, it } from "vitest";
import { accessFor, isAllowedEmail, safeCallbackPath } from "@/lib/access";

describe("safeCallbackPath", () => {
  it("keeps same-site paths", () => {
    expect(safeCallbackPath("/applications/abc?x=1")).toBe("/applications/abc?x=1");
  });
  it("falls back to / for other sites or junk", () => {
    expect(safeCallbackPath("https://evil.test")).toBe("/");
    expect(safeCallbackPath("//evil.test")).toBe("/");
    expect(safeCallbackPath("/\\evil.test")).toBe("/");
    expect(safeCallbackPath(null)).toBe("/");
  });
});

describe("isAllowedEmail", () => {
  it("allows the configured email", () => {
    expect(isAllowedEmail("me@gmail.com", "me@gmail.com")).toBe(true);
  });
  it("ignores case and spaces", () => {
    expect(isAllowedEmail(" Me@Gmail.com ", "me@gmail.com ")).toBe(true);
  });
  it("rejects other emails", () => {
    expect(isAllowedEmail("other@gmail.com", "me@gmail.com")).toBe(false);
  });
  it("rejects empty or missing on either side", () => {
    expect(isAllowedEmail("", "me@gmail.com")).toBe(false);
    expect(isAllowedEmail(null, "me@gmail.com")).toBe(false);
    expect(isAllowedEmail(undefined, "me@gmail.com")).toBe(false);
    expect(isAllowedEmail("me@gmail.com", "")).toBe(false);
    expect(isAllowedEmail("me@gmail.com", undefined)).toBe(false);
  });
});

describe("accessFor", () => {
  it("lets anyone reach the login page and the auth endpoints", () => {
    expect(accessFor("/login", false)).toBe("allow");
    expect(accessFor("/how-it-works", false)).toBe("allow");
    expect(accessFor("/api/auth/callback/google", false)).toBe("allow");
  });
  it("logged-in users go anywhere", () => {
    expect(accessFor("/", true)).toBe("allow");
    expect(accessFor("/api/applications", true)).toBe("allow");
  });
  it("logged-out page requests go to login; API requests get 401", () => {
    expect(accessFor("/", false)).toBe("login");
    expect(accessFor("/applications/abc", false)).toBe("login");
    expect(accessFor("/api/applications", false)).toBe("401");
    expect(accessFor("/api/extract", false)).toBe("401");
  });
  it("the Sheet's sync webhook skips the login check (it checks its own secret)", () => {
    expect(accessFor("/api/calendar/sync", false)).toBe("allow");
    expect(accessFor("/api/calendar/sync/x", false)).toBe("401");
    expect(accessFor("/api/calendar", false)).toBe("401");
    expect(accessFor("/api/gmail/ingest", false)).toBe("allow");
    expect(accessFor("/api/gmail", false)).toBe("401");
  });
  it("does not treat look-alike paths as public", () => {
    expect(accessFor("/login-bypass", false)).toBe("login");
    expect(accessFor("/api/authx", false)).toBe("401");
  });
});
