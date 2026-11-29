// GET /api/applications/:id — row + AI details. PATCH — update some fields (e.g. status).
// Login required: each handler returns 401 when not signed in as the allowed account.
import { unauthorized } from "@/auth";
import { handleDelete, handleGet, handlePatch } from "@/lib/api/handlers";
import { getCalendar, getSheetsApi } from "@/lib/server";

export async function GET(_request: Request, ctx: RouteContext<"/api/applications/[id]">) {
  const denied = await unauthorized();
  if (denied) return denied;
  const { id } = await ctx.params;
  const r = await handleGet(id, { api: getSheetsApi() });
  return Response.json(r.body, { status: r.status });
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/applications/[id]">) {
  const denied = await unauthorized();
  if (denied) return denied;
  const { id } = await ctx.params;
  const r = await handleDelete(id, { api: getSheetsApi(), calendar: getCalendar(new URL(request.url).origin) });
  return Response.json(r.body, { status: r.status });
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/applications/[id]">) {
  const denied = await unauthorized();
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const r = await handlePatch(id, body, { api: getSheetsApi(), calendar: getCalendar(new URL(request.url).origin) });
  return Response.json(r.body, { status: r.status });
}
