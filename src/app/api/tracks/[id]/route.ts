import { trackVisible } from "@/lib/access";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { clampTrackEq, clampTrackVolume } from "@/lib/multitrack";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist") return Response.json({ error: "El multitrack está en Setlist." }, { status: 404 });
  const { id } = await context.params;
  if (!(await trackVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa pista." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as
    | { name?: string; volume?: number; bass?: number; mid?: number; treble?: number; muted?: boolean }
    | null;
  const current = await sql<{ name: string; volume: number; bass: number; mid: number; treble: number; muted: boolean | number }>(
    "select name, volume, bass, mid, treble, muted from work_tracks where id = $1",
    [id],
  );
  const row = current[0];
  if (!row) return Response.json({ error: "No está esa pista." }, { status: 404 });
  const name = body?.name === undefined ? row.name : body.name.trim().slice(0, 80);
  if (!name) return Response.json({ error: "Ponle nombre a la pista." }, { status: 400 });
  const volume = body?.volume === undefined ? clampTrackVolume(Number(row.volume)) : clampTrackVolume(Number(body.volume));
  const bass = body?.bass === undefined ? clampTrackEq(Number(row.bass)) : clampTrackEq(Number(body.bass));
  const mid = body?.mid === undefined ? clampTrackEq(Number(row.mid)) : clampTrackEq(Number(body.mid));
  const treble = body?.treble === undefined ? clampTrackEq(Number(row.treble)) : clampTrackEq(Number(body.treble));
  const muted = body?.muted === undefined ? row.muted === true || row.muted === 1 : Boolean(body.muted);
  await sql("update work_tracks set name = $2, volume = $3, bass = $4, mid = $5, treble = $6, muted = $7 where id = $1", [
    id,
    name,
    volume,
    bass,
    mid,
    treble,
    muted,
  ]);
  return Response.json({ ok: true, name, volume, bass, mid, treble, muted });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist") return Response.json({ error: "El multitrack está en Setlist." }, { status: 404 });
  const { id } = await context.params;
  if (!(await trackVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa pista." }, { status: 404 });
  await sql("delete from work_tracks where id = $1", [id]);
  return Response.json({ ok: true });
}
