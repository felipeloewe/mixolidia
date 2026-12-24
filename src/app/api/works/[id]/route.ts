import { getWork } from "@/lib/queries";
import { ready, sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { id } = await context.params;
  const work = await getWork(id);
  if (!work) return Response.json({ error: "No está esa canción." }, { status: 404 });
  return Response.json({ work });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as
    | { title?: string; artist?: string; notes?: string }
    | null;
  const title = body?.title?.trim() ?? "";
  if (title.length < 1 || title.length > 120) {
    return Response.json({ error: "El título es obligatorio." }, { status: 400 });
  }
  const existing = await sql("select id from works where id = $1", [id]);
  if (existing.length === 0) return Response.json({ error: "No está esa canción." }, { status: 404 });
  await sql(
    "update works set title = $2, artist = $3, notes = $4 where id = $1",
    [id, title, (body?.artist ?? "").trim().slice(0, 120), (body?.notes ?? "").trim().slice(0, 500)],
  );
  return Response.json({ ok: true });
}
