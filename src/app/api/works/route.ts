import { listWorks } from "@/lib/queries";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { normalizeSpotifyUrl, normalizeYoutubeUrl } from "@/lib/links";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const params = new URL(request.url).searchParams;
  const works = await listWorks(params.get("q") ?? "", params.get("style") ?? params.get("kind") ?? "", auth.space, auth.app);
  return Response.json({ works });
}

async function catalogChoice(artistId: string, styleId: string) {
  if (!artistId || !styleId) return "Elige el artista y el estilo de música.";
  const artist = await sql<{ id: string; name: string }>("select id, name from artists where id = $1", [artistId]);
  const style = await sql<{ id: string }>("select id from styles where id = $1", [styleId]);
  if (!artist[0] || !style[0]) return "El artista o el estilo no están creados.";
  const link = await sql(
    "select artist_id from artist_styles where artist_id = $1 and style_id = $2",
    [artistId, styleId],
  );
  if (link.length === 0) return "Ese artista no está en el estilo elegido.";
  return { name: artist[0].name };
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as
    | { title?: string; artist?: string; artistId?: string; styleId?: string; songKind?: string; notes?: string; spotifyUrl?: string; youtubeUrl?: string }
    | null;
  const title = body?.title?.trim() ?? "";
  if (title.length < 1 || title.length > 120) {
    return Response.json({ error: "El título es obligatorio." }, { status: 400 });
  }
  const notes = (body?.notes ?? "").trim().slice(0, 500);
  const spotifyUrl = normalizeSpotifyUrl(body?.spotifyUrl ?? "");
  const youtubeUrl = normalizeYoutubeUrl(body?.youtubeUrl ?? "");
  if (spotifyUrl === null) return Response.json({ error: "La URL de Spotify no es válida." }, { status: 400 });
  if (youtubeUrl === null) return Response.json({ error: "La URL de YouTube no es válida." }, { status: 400 });
  const id = newId("work");

  if (auth.app === "setlist") {
    const songKind = body?.songKind === "original" ? "original" : body?.songKind === "cover" ? "cover" : "";
    if (!songKind) return Response.json({ error: "Elige si es un cover o un tema propio." }, { status: 400 });
    const artist = (body?.artist ?? "").trim().slice(0, 120);
    if (songKind === "cover" && artist.length < 1) {
      return Response.json({ error: "En un cover, pon el artista original." }, { status: 400 });
    }
    await sql(
      "insert into works (id, title, artist, notes, spotify_url, youtube_url, is_sample, owner_kind, owner_id, app, song_kind) values ($1, $2, $3, $4, $5, $6, false, $7, $8, 'setlist', $9)",
      [id, title, artist, notes, spotifyUrl, youtubeUrl, auth.space.kind, auth.space.id, songKind],
    );
    return Response.json({ id }, { status: 201 });
  }

  const choice = await catalogChoice(body?.artistId?.trim() ?? "", body?.styleId?.trim() ?? "");
  if (typeof choice === "string") return Response.json({ error: choice }, { status: 400 });
  await sql(
    "insert into works (id, title, artist, artist_id, style_id, notes, spotify_url, youtube_url, is_sample, owner_kind, owner_id, app) values ($1, $2, $3, $4, $5, $6, $7, $8, false, $9, $10, 'playlist')",
    [id, title, choice.name, body?.artistId?.trim(), body?.styleId?.trim(), notes, spotifyUrl, youtubeUrl, auth.space.kind, auth.space.id],
  );
  return Response.json({ id }, { status: 201 });
}
