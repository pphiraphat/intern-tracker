// GET /api/applications — all rows. POST — save a reviewed posting (409 if the URL already exists).
// Login required: each handler returns 401 when not signed in as the allowed account.
import { unauthorized } from "@/auth";
import { connection } from "next/server";
import { handleCreate, handleList } from "@/lib/api/handlers";
import { getCalendar, getGemini, getSheetsApi } from "@/lib/server";

export async function GET() {
  const denied = await unauthorized();
  if (denied) return denied;
  await connection();
  const r = await handleList({ api: getSheetsApi() });
  return Response.json(r.body, { status: r.status });
}

export async function POST(request: Request) {
  const denied = await unauthorized();
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const r = await handleCreate(body, { api: getSheetsApi(), model: getGemini().model, calendar: getCalendar(new URL(request.url).origin) });
  return Response.json(r.body, { status: r.status });
}
