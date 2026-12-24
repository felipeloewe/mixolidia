import { getWork } from "@/lib/queries";
import { ready, sql } from "@/lib/db";
import { normalizeSpotifyUrl, normalizeYoutubeUrl } from "@/lib/links";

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
    | { title?: string; artistId?: string; styleId?: string; notes?: string; spotifyUrl?: string; youtubeUrl?: string }
    | null;
  const existing = await sql("select id from works where id = $1", [id]);
  if (existing.length === 0) return Response.json({ error: "No está esa canción." }, { status: 404 });

  if (body && body.title === undefined && (body.spotifyUrl !== undefined || body.youtubeUrl !== undefined)) {
    const spotifyUrl = normalizeSpotifyUrl(body.spotifyUrl ?? "");
    const youtubeUrl = normalizeYoutubeUrl(body.youtubeUrl ?? "");
    if (spotifyUrl === null) return Response.json({ error: "La URL de Spotify no es válida." }, { status: 400 });
    if (youtubeUrl === null) return Response.json({ error: "La URL de YouTube no es válida." }, { status: 400 });
    await sql("update works set spotify_url = $2, youtube_url = $3 where id = $1", [id, spotifyUrl, youtubeUrl]);
    return Response.json({ ok: true });
  }

  const title = body?.title?.trim() ?? "";
  if (title.length < 1 || title.length > 120) {
    return Response.json({ error: "El título es obligatorio." }, { status: 400 });
  }
  const artistId = body?.artistId?.trim() ?? "";
  const styleId = body?.styleId?.trim() ?? "";
  const artist = await sql<{ name: string }>("select name from artists where id = $1", [artistId]);
  const style = await sql("select id from styles where id = $1", [styleId]);
  const link = await sql(
    "select artist_id from artist_styles where artist_id = $1 and style_id = $2",
    [artistId, styleId],
  );
  if (!artist[0] || style.length === 0 || link.length === 0) {
    return Response.json({ error: "Elige un artista y un estilo ya creados." }, { status: 400 });
  }
  await sql(
    "update works set title = $2, artist = $3, artist_id = $4, style_id = $5, notes = $6 where id = $1",
    [id, title, artist[0].name, artistId, styleId, (body?.notes ?? "").trim().slice(0, 500)],
  );
  return Response.json({ ok: true });
}
