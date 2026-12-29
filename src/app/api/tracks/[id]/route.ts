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
    | { name?: string; volume?: number; bass?: number; bassHigh?: number; mid?: number; midHigh?: number; treble?: number; trebleHigh?: number; muted?: boolean }
    | null;
  const current = await sql<{
    name: string;
    volume: number;
    bass: number;
    bass_high: number;
    mid: number;
    mid_high: number;
    treble: number;
    treble_high: number;
    muted: boolean | number;
  }>(
    "select name, volume, bass, bass_high, mid, mid_high, treble, treble_high, muted from work_tracks where id = $1",
    [id],
  );
  const row = current[0];
  if (!row) return Response.json({ error: "No está esa pista." }, { status: 404 });
  const name = body?.name === undefined ? row.name : body.name.trim().slice(0, 80);
  if (!name) return Response.json({ error: "Ponle nombre a la pista." }, { status: 400 });
  const volume = body?.volume === undefined ? clampTrackVolume(Number(row.volume)) : clampTrackVolume(Number(body.volume));
  const bass = body?.bass === undefined ? clampTrackEq(Number(row.bass)) : clampTrackEq(Number(body.bass));
  const bassHigh = body?.bassHigh === undefined ? clampTrackEq(Number(row.bass_high)) : clampTrackEq(Number(body.bassHigh));
  const mid = body?.mid === undefined ? clampTrackEq(Number(row.mid)) : clampTrackEq(Number(body.mid));
  const midHigh = body?.midHigh === undefined ? clampTrackEq(Number(row.mid_high)) : clampTrackEq(Number(body.midHigh));
  const treble = body?.treble === undefined ? clampTrackEq(Number(row.treble)) : clampTrackEq(Number(body.treble));
  const trebleHigh = body?.trebleHigh === undefined ? clampTrackEq(Number(row.treble_high)) : clampTrackEq(Number(body.trebleHigh));
  const muted = body?.muted === undefined ? row.muted === true || row.muted === 1 : Boolean(body.muted);
  await sql(
    "update work_tracks set name = $2, volume = $3, bass = $4, bass_high = $5, mid = $6, mid_high = $7, treble = $8, treble_high = $9, muted = $10 where id = $1",
    [id, name, volume, bass, bassHigh, mid, midHigh, treble, trebleHigh, muted],
  );
  return Response.json({ ok: true, name, volume, bass, bassHigh, mid, midHigh, treble, trebleHigh, muted });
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
