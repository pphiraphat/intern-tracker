// PATCH /api/updates
//   { ids, state: "seen" | "new" } — acknowledge items in the "อัปเดตใหม่" card, or undo.
//   { id, status }                 — the user's reading of a "ต้องตรวจ" email: move its application to that status.
import { z } from "zod";
import { unauthorized } from "@/auth";
import { handleResolveUpdate } from "@/lib/api/updates";
import { todayIso } from "@/lib/dates";
import { getCalendar, getSheetsApi } from "@/lib/server";
import { setUpdateState } from "@/lib/sheets/updates";

const StateBody = z.object({ ids: z.array(z.string().min(1)).min(1).max(200), state: z.enum(["seen", "new"]) });

export async function PATCH(request: Request) {
  const denied = await unauthorized();
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && "status" in body) {
    const r = await handleResolveUpdate(body, { api: getSheetsApi(), calendar: getCalendar(), todayIso: todayIso() });
    return Response.json(r.body, { status: r.status });
  }
  const parsed = StateBody.safeParse(body);
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const changed = await setUpdateState(getSheetsApi(), parsed.data.ids, parsed.data.state);
  return Response.json({ changed });
}
