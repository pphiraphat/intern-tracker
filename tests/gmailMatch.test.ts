import { describe, expect, it } from "vitest";
import { matchEmail, type IncomingEmail } from "@/lib/gmail/match";
import type { Application } from "@/lib/types";

const app = (over: Partial<Application>): Application => ({
  id: "a", rowNumber: 2, company: "SCG", position: "", programType: "Co-op", applyClose: null, appliedDate: null,
  applyChannel: "", status: "Applied", postingUrl: "", notes: "", contacts: "", interviewAt: null, ...over,
});
const mail = (over: Partial<IncomingEmail>): IncomingEmail => ({
  id: "m1", threadId: "t1", from: "HR <hr@example.com>", subject: "Hello", date: "2026-11-29T10:00:00Z", body: "", ...over,
});

const scg = app({ id: "scg", company: "SCG", contacts: "scg.com" });
const datax = app({ id: "datax", company: "DataX", contacts: "somchai.hr@gmail.com" });
const agoda = app({ id: "agoda", company: "Agoda", contacts: "" });
const apps = [scg, datax, agoda];

describe("matchEmail", () => {
  it("company domain matches, including subdomains", () => {
    expect(matchEmail(mail({ from: "SCG Recruit <recruit@scg.com>" }), apps)).toEqual({ apps: [scg], by: "domain" });
    expect(matchEmail(mail({ from: "noreply@careers.scg.com" }), apps)).toEqual({ apps: [scg], by: "domain" });
  });

  it("a personal address in the contacts column matches exactly — never the whole gmail.com", () => {
    expect(matchEmail(mail({ from: "Somchai <Somchai.HR@gmail.com>" }), apps)).toEqual({ apps: [datax], by: "address" });
    expect(matchEmail(mail({ from: "someone.else@gmail.com" }), apps)).toEqual({ apps: [], by: null });
  });

  it("company name in the subject or the start of the body (e.g. Workday, recruiters)", () => {
    expect(matchEmail(mail({ from: "no-reply@myworkday.com", subject: "Your application to Agoda" }), apps)).toEqual({ apps: [agoda], by: "name" });
    expect(matchEmail(mail({ from: "jobs@recruiter.co", body: "Thank you for applying to DataX's internship..." }), apps)).toEqual({ apps: [datax], by: "name" });
  });

  it("names match as whole words only", () => {
    expect(matchEmail(mail({ subject: "SCGJP newsletter" }), apps).apps).toEqual([]);
  });

  it("very short names are not matched by name (too many false hits)", () => {
    const ai = app({ id: "ai", company: "AI" });
    expect(matchEmail(mail({ subject: "AI internship update" }), [ai]).apps).toEqual([]);
  });

  it("several applications → all returned (the caller marks it for review)", () => {
    const scgChem = app({ id: "scgc", company: "SCG Chemicals", contacts: "scg.com" });
    expect(matchEmail(mail({ from: "hr@scg.com" }), [scg, scgChem]).apps.map((a) => a.id)).toEqual(["scg", "scgc"]);
  });

  it("a domain match wins over name mentions", () => {
    expect(matchEmail(mail({ from: "hr@scg.com", subject: "SCG vs Agoda" }), apps)).toEqual({ apps: [scg], by: "domain" });
  });

  it("a careers-site subdomain in contacts still matches the company's mail domain", () => {
    const scgSite = app({ id: "scg2", company: "SCG", contacts: "career.scg.com" });
    expect(matchEmail(mail({ from: "recruit@scg.com" }), [scgSite])).toEqual({ apps: [scgSite], by: "domain" });
    expect(matchEmail(mail({ from: "noreply@jobs.scg.com" }), [scgSite]).by).toBe("domain");
    expect(matchEmail(mail({ from: "hr@notscg.com" }), [scgSite]).by).not.toBe("domain");
  });

  it("rows typed without an id are ignored", () => {
    expect(matchEmail(mail({ from: "hr@scg.com" }), [app({ id: "", contacts: "scg.com" })]).apps).toEqual([]);
  });
});
