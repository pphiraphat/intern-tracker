// The dashboard's "อัปเดตใหม่" card: the user picks what a "ต้องตรวจ" email means, and the app does what
// Gmail sync would have done — moves the application to that status (plus the applied date and a note),
// updates the calendar, and records the outcome on the email's row.
// Unlike sync, any status may be picked (the user read the email), including going back a step.
import { z } from "zod";
import { reconcileCalendar } from "../calendar/reconcile";
import type { SheetsApi } from "../sheets/api";
import { getApplication, updateApplication } from "../sheets/applications";
import { getUpdate, setUpdateStatus } from "../sheets/updates";
import { STATUSES, type Application } from "../types";
import { appendNote, bangkokDate } from "./gmailIngest";
import { calendarStep, type CalendarDeps, type HandlerResult } from "./handlers";

const ResolveBody = z.object({ id: z.string().min(1), status: z.enum(STATUSES) });

export async function handleResolveUpdate(body: unknown, deps: { api: SheetsApi; calendar?: CalendarDeps; todayIso: string }): Promise<HandlerResult> {
  const parsed = ResolveBody.safeParse(body);
  if (!parsed.success) return { status: 400, body: { error: "bad_request" } };
  const { id, status } = parsed.data;

  const update = await getUpdate(deps.api, id);
  if (!update) return { status: 404, body: { error: "not_found" } };
  if (update.status) return { status: 409, body: { error: "already_set", message: "อีเมลนี้อัปเดตสถานะไปแล้ว" } };
  if (!update.appId) return { status: 409, body: { error: "several_apps", message: "อีเมลนี้ตรงกับหลายใบสมัคร — แก้สถานะในหน้าแก้ไขแทน" } };
  const app = await getApplication(deps.api, update.appId);
  if (!app) return { status: 404, body: { error: "app_not_found", message: "ไม่พบใบสมัครนี้ใน Sheet แล้ว" } };

  const day = bangkokDate(update.receivedAt, deps.todayIso);
  const [, mm, dd] = day.split("-");
  const reason = update.meta.split(" · ")[0] || "อีเมลจาก HR";
  const patch: Partial<Application> = { status, notes: appendNote(app.notes, `[Gmail ${dd}/${mm}] ${reason}`) };
  if (status === "Applied" && !app.appliedDate) patch.appliedDate = day;
  const updated = await updateApplication(deps.api, app.id, patch);
  await setUpdateStatus(deps.api, update, status);
  const cal = await calendarStep(deps.calendar, (c) => reconcileCalendar(deps.api, c.api, [updated], c.appUrl, [updated.id]));
  return { status: 200, body: { id, status, ...cal } };
}
