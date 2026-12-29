import { workVisible } from "@/lib/access";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { isKaraokeHost, requestHost } from "@/lib/hosts";
import { isSingerMode, isVocalTrack } from "@/lib/karaoke";

export const dynamic = "force-dynamic";

async function load(workId: string) {
  const works = await sql<{ id: string; title: string; artist: string }>(
    "select id, title, artist from works where id = $1",
    [workId],
  );
  const work = works[0];
  if (!work) return null;
  const lyrics = await sql<{ lyrics: string; singer_mode: string }>(
    "select lyrics, singer_mode from karaoke_lyrics where work_id = $1",
    [workId],
  );
  const versions = await sql<{ id: string; name: string }>(
    "select id, name from versions where work_id = $1 order by created_at desc limit 1",
    [workId],
  );
  const tracks = await sql<{ id: string; name: string }>(
    "select id, name from work_tracks where work_id = $1 order by position asc, created_at asc",
    [workId],
  );
  const backing = tracks.filter((track) => !isVocalTrack(track.name));
  return {
    work,
    lyrics: lyrics[0]?.lyrics ?? "",
    singerMode: isSingerMode(lyrics[0]?.singer_mode ?? "") ? lyrics[0]?.singer_mode : "solista",
    version: versions[0] ?? null,
    tracks: tracks.map((track) => ({ ...track, vocal: isVocalTrack(track.name) })),
    backingReady: tracks.length > 0 && backing.length > 0 && backing.length < tracks.length,
  };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (!isKaraokeHost(requestHost(request))) return Response.json({ error: "El karaoke está en su propia app." }, { status: 404 });
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });
  const data = await load(id);
  if (!data) return Response.json({ error: "No está esa canción." }, { status: 404 });
  return Response.json(data);
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (!isKaraokeHost(requestHost(request))) return Response.json({ error: "El karaoke está en su propia app." }, { status: 404 });
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { lyrics?: string; singerMode?: string } | null;
  const lyrics = (body?.lyrics ?? "").slice(0, 20000);
  const singerMode = body?.singerMode && isSingerMode(body.singerMode) ? body.singerMode : "solista";
  const existing = await sql("select work_id from karaoke_lyrics where work_id = $1", [id]);
  if (existing[0]) {
    await sql(
      "update karaoke_lyrics set lyrics = $2, singer_mode = $3, updated_at = CURRENT_TIMESTAMP where work_id = $1",
      [id, lyrics, singerMode],
    );
  } else {
    await sql(
      "insert into karaoke_lyrics (work_id, lyrics, singer_mode) values ($1, $2, $3)",
      [id, lyrics, singerMode],
    );
  }
  const data = await load(id);
  return Response.json(data);
}
