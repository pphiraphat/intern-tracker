import { describe, expect, it } from "vitest";
import { buildEmailPrompt, classifyEmail, EMAIL_PROMPT_VERSION } from "@/lib/gmail/classify";
import type { IncomingEmail } from "@/lib/gmail/match";

const email: IncomingEmail = {
  id: "m1", threadId: "t1", from: "HR <hr@scg.com>", subject: "Interview invitation", date: "2026-11-29T03:00:00Z",
  body: "Dear candidate, we would like to invite you to an interview on 10 January 2027 at 13:30. ".repeat(200),
};
const app = { company: "SCG", position: "Data Analyst", status: "Applied" as const };
const answer = (o: object) => async () => JSON.stringify({ category: "interview", confident: true, interviewAt: "2027-01-10T13:30", reason: "นัดสัมภาษณ์", ...o });

describe("buildEmailPrompt", () => {
  it("includes the application, the email, today, and only the start of a long body", () => {
    const p = buildEmailPrompt(app, email, "2026-11-29");
    expect(p).toContain("SCG");
    expect(p).toContain("Interview invitation");
    expect(p).toContain("2026-11-29");
    expect(p.length).toBeLessThan(6000);
  });
  it("tells the model never to guess an interview date", () => {
    expect(buildEmailPrompt(app, email, "2026-11-29")).toMatch(/never guess/i);
    expect(EMAIL_PROMPT_VERSION).toMatch(/^e\d+$/);
  });
});

describe("classifyEmail", () => {
  it("returns the validated classification", async () => {
    expect(await classifyEmail(app, email, answer({}), "2026-11-29")).toEqual({ category: "interview", confident: true, interviewAt: "2027-01-10T13:30", reason: "นัดสัมภาษณ์" });
  });
  it("a malformed interview date becomes null", async () => {
    expect(await classifyEmail(app, email, answer({ interviewAt: "next Monday" }), "2026-11-29")).toMatchObject({ interviewAt: null });
  });
  it("a Buddhist-era year is converted", async () => {
    expect(await classifyEmail(app, email, answer({ interviewAt: "2570-01-10T13:30" }), "2026-11-29")).toMatchObject({ interviewAt: "2027-01-10T13:30" });
  });
  it("invalid JSON → throws (so the batch is retried next run)", async () => {
    await expect(classifyEmail(app, email, async () => "not json", "2026-11-29")).rejects.toThrow();
  });
});
