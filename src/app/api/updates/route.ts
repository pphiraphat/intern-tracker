// PATCH /api/updates — { ids, state: "seen" | "new" }: acknowledge items in the "อัปเดตใหม่" card, or undo.
import { z } from "zod";
import { unauthorized } from "@/auth";
import { getSheetsApi } from "@/lib/server";
import { setUpdateState } from "@/lib/sheets/updates";

const Body = z.object({ ids: z.array(z.string().min(1)).min(1).max(200), state: z.enum(["seen", "new"]) });

export async function PATCH(request: Request) {
  const denied = await unauthorized();
  if (denied) return denied;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const changed = await setUpdateState(getSheetsApi(), parsed.data.ids, parsed.data.state);
  return Response.json({ changed });
}
