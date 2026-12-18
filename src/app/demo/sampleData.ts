// Made-up companies and applications for the README screenshots (dev-only /demo pages).
// Not real data — nothing here comes from the user's Sheet.
import type { PostingExtraction } from "@/lib/schema";
import type { Application, UpdateItem } from "@/lib/types";

export const DEMO_TODAY = "2026-11-29";

const base = { appliedDate: null, postingUrl: "", notes: "", contacts: "", interviewAt: null, applyClose: null } as const;
let row = 2;
const app = (o: Partial<Application> & Pick<Application, "id" | "company" | "position" | "programType" | "status" | "applyChannel">): Application => ({
  ...base,
  rowNumber: row++,
  ...o,
});

export const DEMO_APPS: Application[] = [
  app({ id: "d1", company: "Siam Data Labs", position: "Data Analyst Intern", programType: "Summer", status: "ยังไม่สมัคร", applyChannel: "JobsDB", applyClose: "2026-12-01" }),
  app({ id: "d2", company: "Nova Robotics", position: "Robotics Software Intern", programType: "Co-op", status: "ยังไม่สมัคร", applyChannel: "เว็บบริษัท", applyClose: "2026-12-10" }),
  app({ id: "d3", company: "Chao Phraya Bank", position: "Data Engineer Intern", programType: "Co-op", status: "ยังไม่สมัคร", applyChannel: "LinkedIn", applyClose: "2026-12-05" }),
  app({ id: "d4", company: "Lanna AI", position: "Machine Learning Intern", programType: "Summer", status: "Interviewed", applyChannel: "Email", appliedDate: "2026-11-20", interviewAt: "2026-12-05T10:00", contacts: "lanna-ai.example" }),
  app({ id: "d5", company: "Kinnaree Cloud", position: "Backend Developer Intern", programType: "Both", status: "Applied", applyChannel: "เว็บบริษัท", appliedDate: "2026-11-15" }),
  app({ id: "d6", company: "Andaman Games", position: "Game Developer Intern", programType: "Summer", status: "Pre-Screening", applyChannel: "Google Form", appliedDate: "2026-11-10" }),
  app({ id: "d7", company: "Mekong Pay", position: "Frontend Developer Intern", programType: "Summer", status: "Offered", applyChannel: "LINE", appliedDate: "2026-11-01" }),
  app({ id: "d8", company: "Isan AgriTech", position: "IoT Engineer Intern", programType: "Co-op", status: "Rejected / Cancelled", applyChannel: "Email", appliedDate: "2026-10-25" }),
  app({ id: "d9", company: "Sukhumvit Media", position: "", programType: "ไม่ระบุ", status: "ยังไม่สมัคร", applyChannel: "อื่น ๆ", applyClose: "2027-01-15" }),
];

export const DEMO_UPDATES: UpdateItem[] = [
  { id: "u1", company: "Lanna AI", appId: "d4", status: "Interviewed", meta: "เชิญสัมภาษณ์ 5 ธ.ค. 10:00 ทาง Google Meet", gmailUrl: "#" },
  { id: "u2", company: "Mekong Pay", appId: "d7", status: "Offered", meta: "ยื่นข้อเสนอฝึกงาน ตอบกลับภายใน 7 วัน", gmailUrl: "#" },
  { id: "u3", company: "Kinnaree Cloud", appId: "d5", status: null, meta: "ขอ transcript เพิ่ม · AI ไม่แน่ใจว่าอีเมลนี้หมายถึงอะไร", gmailUrl: "#" },
];

export const DEMO_POSTING_TEXT = `Nova Robotics — Robotics Software Intern (Co-operative Education)

Application Period: November - December
Internship Period: June - November 2027 (6 months)

Responsibilities
- Develop ROS 2 nodes for warehouse robots
- Write simulation tests in Gazebo

Qualifications
- 3rd or 4th year student in Computer, Electrical or Mechatronics Engineering
- Python or C++
- GPA 2.75 or above

Allowance: THB 600 / day · Location: Bangkok (hybrid)
Apply: https://careers.nova-robotics.example/apply`;

export const DEMO_EXTRACTION: PostingExtraction = {
  company: "Nova Robotics",
  position: "Robotics Software Intern",
  track: "Software",
  programType: "Co-op",
  duration: "6 months",
  period: "June - November 2027",
  applyOpen: "2026-11-01",
  applyClose: "2026-12-31",
  qualifications: ["3rd or 4th year student in Computer, Electrical or Mechatronics Engineering", "Python or C++", "GPA 2.75 or above"],
  location: "Bangkok (hybrid)",
  compensation: "THB 600 / day",
  requiredDocuments: [],
  applyChannel: "company website https://careers.nova-robotics.example/apply",
  applyEmail: null,
  notes: "Application Period: November - December",
  uncertainFields: ["applyOpen", "applyClose"],
};

export const DEMO_EDIT_APP = DEMO_APPS[3];
export const DEMO_EDIT_DETAILS: PostingExtraction = {
  company: "Lanna AI",
  position: "Machine Learning Intern",
  track: "AI",
  programType: "Summer",
  duration: "3 months",
  period: "March - May 2027",
  applyOpen: null,
  applyClose: null,
  qualifications: ["Python, PyTorch", "Basic statistics", "Portfolio or GitHub"],
  location: "Chiang Mai",
  compensation: "THB 15,000 / month",
  requiredDocuments: ["Resume", "Transcript"],
  applyChannel: "Email",
  applyEmail: "jobs@lanna-ai.example",
  notes: null,
  uncertainFields: [],
};
