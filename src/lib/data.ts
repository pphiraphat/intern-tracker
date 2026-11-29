// Where the dashboard gets its data: the Google Sheet (via the service account).
// Gmail updates come later (stage 5), so getUpdates is still empty.
import "server-only";
import { listApplications } from "./sheets/applications";
import { getSheetsApi } from "./server";
import type { Application, UpdateItem } from "./types";

export async function getApplications(): Promise<{ apps: Application[]; error: string | null }> {
  try {
    return { apps: await listApplications(getSheetsApi()), error: null };
  } catch (e) {
    console.error("[dashboard] reading Google Sheet failed:", e instanceof Error ? e.message : e);
    const missingEnv = e instanceof Error && /environment variables/.test(e.message);
    return {
      apps: [],
      error: missingEnv ? "ยังไม่ได้ตั้งค่า Google Sheet ใน .env.local" : "อ่านข้อมูลจาก Google Sheet ไม่สำเร็จ ลองรีเฟรชอีกครั้ง",
    };
  }
}

export async function getUpdates(): Promise<UpdateItem[]> {
  return [];
}
