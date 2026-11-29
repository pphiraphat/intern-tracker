// Where the dashboard gets its data: the Google Sheet (via the service account).
// "อัปเดตใหม่" items come from the hidden _updates tab, filled by the hourly Gmail check.
import "server-only";
import { after } from "next/server";
import { reconcileCalendar } from "./calendar/reconcile";
import { listApplications } from "./sheets/applications";
import { listNewUpdates } from "./sheets/updates";
import { getCalendar, getSheetsApi } from "./server";
import type { Application, UpdateItem } from "./types";

export async function getApplications(): Promise<{ apps: Application[]; error: string | null }> {
  try {
    const apps = await listApplications(getSheetsApi());
    syncCalendarAfterResponse(apps);
    return { apps, error: null };
  } catch (e) {
    console.error("[dashboard] reading Google Sheet failed:", e instanceof Error ? e.message : e);
    const missingEnv = e instanceof Error && /environment variables/.test(e.message);
    return {
      apps: [],
      error: missingEnv ? "ยังไม่ได้ตั้งค่า Google Sheet ใน .env.local" : "อ่านข้อมูลจาก Google Sheet ไม่สำเร็จ ลองรีเฟรชอีกครั้ง",
    };
  }
}

/**
 * Edits made directly in the Sheet (not through the app) reach the calendar here: after the dashboard
 * is sent, compare the Sheet with what the calendar was last given and fix only the differences.
 * Runs after the response, so it never slows the page; errors are only logged.
 */
function syncCalendarAfterResponse(apps: Application[]) {
  const calendar = getCalendar();
  if (!calendar) return;
  after(async () => {
    try {
      const r = await reconcileCalendar(getSheetsApi(), calendar.api, apps, calendar.appUrl);
      if (r.updated || r.removed || r.failed) console.log(`[calendar] sheet check: ${r.updated} updated, ${r.removed} removed, ${r.failed} failed`);
    } catch (e) {
      console.error("[calendar] sheet check failed:", e instanceof Error ? e.message : e);
    }
  });
}

export async function getUpdates(): Promise<UpdateItem[]> {
  try {
    return await listNewUpdates(getSheetsApi());
  } catch (e) {
    console.error("[dashboard] reading updates failed:", e instanceof Error ? e.message : e);
    return [];
  }
}
