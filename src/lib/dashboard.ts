// Pure logic behind the dashboard: what goes in the "ใกล้ปิดรับ" card, filtering, and summary numbers.
import { daysBetween } from "./dates";
import type { Application, Status } from "./types";

export const RED_DAYS = 3;
export const ORANGE_DAYS = 7;

export type UrgentItem = { app: Application; daysLeft: number; level: "red" | "orange" | "normal" };

/** Not-yet-applied rows with a deadline today or later, nearest first. */
export function selectUrgent(apps: Application[], today: string): UrgentItem[] {
  return apps
    .filter((a) => a.status === "ยังไม่สมัคร" && a.applyClose)
    .map((a) => ({ app: a, daysLeft: daysBetween(today, a.applyClose!) }))
    .filter((u) => u.daysLeft >= 0)
    .sort((x, y) => x.daysLeft - y.daysLeft)
    .map((u) => ({ ...u, level: u.daysLeft <= RED_DAYS ? "red" : u.daysLeft <= ORANGE_DAYS ? "orange" : "normal" }));
}

export function filterApplications(apps: Application[], status: Status | "all", programType: string | "all"): Application[] {
  return apps.filter((a) => (status === "all" || a.status === status) && (programType === "all" || a.programType === programType));
}

const WAITING: Status[] = ["Applied", "Pre-Screening", "No Response"];

export function summarize(apps: Application[]): { total: number; waiting: number; interviews: number } {
  return {
    total: apps.length,
    waiting: apps.filter((a) => a.status !== "" && WAITING.includes(a.status)).length,
    interviews: apps.filter((a) => a.status === "Interviewed").length,
  };
}
