import { describe, expect, it } from "vitest";
import { parseEnv, pickEnv } from "@/lib/env";

describe("pickEnv", () => {
  it("returns only the requested vars and ignores missing unrelated ones", () => {
    expect(pickEnv(["GEMINI_API_KEY", "GEMINI_MODEL"], { GEMINI_API_KEY: "k", GEMINI_MODEL: "m" })).toEqual({ GEMINI_API_KEY: "k", GEMINI_MODEL: "m" });
  });
  it("throws naming only the missing requested vars", () => {
    expect(() => pickEnv(["SPREADSHEET_ID", "GEMINI_MODEL"], { GEMINI_MODEL: "m" })).toThrow(/SPREADSHEET_ID/);
  });
  it("unescapes the private key", () => {
    expect(pickEnv(["GOOGLE_SERVICE_ACCOUNT_KEY"], { GOOGLE_SERVICE_ACCOUNT_KEY: "a\\nb" }).GOOGLE_SERVICE_ACCOUNT_KEY).toBe("a\nb");
  });
});

const fullEnv = {
  GEMINI_API_KEY: "k",
  GEMINI_MODEL: "m",
  SPREADSHEET_ID: "s",
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "sa@x.iam.gserviceaccount.com",
  GOOGLE_SERVICE_ACCOUNT_KEY: "key",
  AUTH_SECRET: "a",
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "sec",
  ALLOWED_EMAIL: "me@example.com",
};

describe("parseEnv", () => {
  it("throws naming missing vars", () => {
    expect(() => parseEnv({})).toThrow(/GEMINI_API_KEY/);
  });

  it("unescapes private key newlines", () => {
    const env = parseEnv({ ...fullEnv, GOOGLE_SERVICE_ACCOUNT_KEY: "a\\nb" });
    expect(env.GOOGLE_SERVICE_ACCOUNT_KEY).toBe("a\nb");
  });
});
