import { MAX_AUDIO_BYTES, normalizeMime, safeFileName } from "@/lib/audio";
import { workVisible } from "@/lib/access";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { newId } from "@/lib/ids";
import { MAX_TRACKS, clampTrackEq, clampTrackVolume } from "@/lib/multitrack";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist") return Response.json({ error: "El multitrack está en Setlist." }, { status: 404 });
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });
  const tracks = await sql<{
    id: string;
    name: string;
    file_name: string;
    byte_size: number;
    position: number;
    volume: number;
    bass: number;
    bass_high: number;
    mid: number;
    mid_high: number;
    treble: number;
    treble_high: number;
    muted: boolean | number;
    is_sample: boolean | number;
  }>(
    `select id, name, file_name, byte_size, position, volume, bass, bass_high, mid, mid_high, treble, treble_high, muted, is_sample
       from work_tracks
      where work_id = $1
      order by position asc, created_at asc`,
    [id],
  );
  return Response.json({
    tracks: tracks.map((track) => ({
      ...track,
      volume: clampTrackVolume(Number(track.volume)),
      bass: clampTrackEq(Number(track.bass)),
      bassHigh: clampTrackEq(Number(track.bass_high)),
      mid: clampTrackEq(Number(track.mid)),
      midHigh: clampTrackEq(Number(track.mid_high)),
      treble: clampTrackEq(Number(track.treble)),
      trebleHigh: clampTrackEq(Number(track.treble_high)),
      muted: track.muted === true || track.muted === 1,
      is_sample: track.is_sample === true || track.is_sample === 1,
    })),
    max: MAX_TRACKS,
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist") return Response.json({ error: "El multitrack está en Setlist." }, { status: 404 });
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });

  const count = await sql<{ n: number }>("select count(*) as n from work_tracks where work_id = $1", [id]);
  if (Number(count[0]?.n ?? 0) >= MAX_TRACKS) {
    return Response.json({ error: "Esta canción ya tiene 10 pistas." }, { status: 409 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ error: "No llegó el archivo." }, { status: 400 });
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const file = form.get("file");
  if (!name) return Response.json({ error: "Ponle nombre a la pista." }, { status: 400 });
  if (!(file instanceof File)) return Response.json({ error: "Elige un archivo de audio." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "El archivo tiene que pesar menos de 25 MB." }, { status: 400 });
  }
  const fileName = safeFileName(file.name);
  const mime = normalizeMime(file.type, fileName);
  if (!mime) return Response.json({ error: "Ese formato de audio no se puede subir." }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const trackId = newId("trk");
  const position = Number(count[0]?.n ?? 0);
  await sql(
    `insert into work_tracks
      (id, work_id, name, file_name, mime_type, byte_size, audio, position, volume, muted, is_sample)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 1, false, false)`,
    [trackId, id, name, fileName, mime, bytes.length, bytes, position],
  );
  return Response.json({ id: trackId }, { status: 201 });
}
