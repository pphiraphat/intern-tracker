import { describe, expect, it } from "vitest";
import { normalizeApplyChannel } from "@/lib/applyChannel";
import { suggestContacts } from "@/lib/contacts";
import { mapExtractionToApplication } from "@/lib/mapExtraction";
import { validPosting } from "./fixtures";

describe("normalizeApplyChannel", () => {
  it("maps keywords to dropdown values", () => {
    expect(normalizeApplyChannel("Apply on LinkedIn")).toBe("LinkedIn");
    expect(normalizeApplyChannel("สมัครผ่าน JobsDB")).toBe("JobsDB");
    expect(normalizeApplyChannel("ส่ง CV ทางอีเมล hr@x.com")).toBe("Email");
    expect(normalizeApplyChannel(null, "https://forms.gle/abc")).toBe("Google Form");
    expect(normalizeApplyChannel("สมัครที่เว็บไซต์บริษัท")).toBe("เว็บบริษัท");
  });
  it("keeps exact dropdown values", () => expect(normalizeApplyChannel("Google Form")).toBe("Google Form"));
  it("detects LINE (links and handles)", () => {
    expect(normalizeApplyChannel("http://line.me/ti/p/@scgcareer")).toBe("LINE");
    expect(normalizeApplyChannel("https://lin.ee/abc123")).toBe("LINE");
    expect(normalizeApplyChannel("สมัครผ่าน LINE @SCGCareer")).toBe("LINE");
    expect(normalizeApplyChannel("LINE")).toBe("LINE");
  });
  it("does not mistake words containing 'line' for LINE", () => {
    expect(normalizeApplyChannel("apply online at our website")).toBe("เว็บบริษัท");
    expect(normalizeApplyChannel("deadline soon")).toBe("อื่น ๆ");
  });
  it("falls back to อื่น ๆ", () => {
    expect(normalizeApplyChannel("ยื่นใบสมัครด้วยตนเองที่สำนักงาน")).toBe("อื่น ๆ");
    expect(normalizeApplyChannel(null)).toBe("อื่น ๆ");
  });
});

describe("suggestContacts", () => {
  it("company email → domain", () => expect(suggestContacts("hr@scg.com", null)).toBe("scg.com"));
  it("personal email → full address", () => expect(suggestContacts("somchai.hr@gmail.com", null)).toBe("somchai.hr@gmail.com"));
  it("company site URL → host", () => expect(suggestContacts(null, "https://www.agoda.com/careers/123")).toBe("agoda.com"));
  it("job board URL → empty", () => {
    expect(suggestContacts(null, "https://th.linkedin.com/jobs/1")).toBe("");
    expect(suggestContacts(null, "https://th.jobsdb.com/job/1")).toBe("");
  });
  it("nothing → empty", () => expect(suggestContacts(null, null)).toBe(""));
});

describe("mapExtractionToApplication", () => {
  it("maps fields and starts as ยังไม่สมัคร", () => {
    expect(mapExtractionToApplication(validPosting, "https://www.scg.com/jobs/1")).toMatchObject({
      company: "SCG", position: "AI Engineer Intern", programType: "Co-op", applyClose: "2026-01-15",
      status: "ยังไม่สมัคร", applyChannel: "เว็บบริษัท", contacts: "scg.com", postingUrl: "https://www.scg.com/jobs/1", notes: "",
    });
  });
  it("null company/position → empty strings (user must fill)", () => {
    expect(mapExtractionToApplication({ ...validPosting, company: null, position: null }, null)).toMatchObject({ company: "", position: "" });
  });
  it("placeholder words like 'Unknown' are treated as missing", () => {
    expect(mapExtractionToApplication({ ...validPosting, company: "Unknown", position: "N/A" }, null)).toMatchObject({ company: "", position: "" });
  });
  it("Unknown program type → ไม่ระบุ (option is back in the dropdown)", () => {
    expect(mapExtractionToApplication({ ...validPosting, programType: "Unknown" }, null)).toMatchObject({ programType: "ไม่ระบุ" });
  });
});
