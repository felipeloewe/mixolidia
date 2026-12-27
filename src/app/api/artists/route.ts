import { listArtists } from "@/lib/queries";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app === "setlist") return Response.json({ error: "Setlist no usa el catálogo de artistas." }, { status: 404 });
  const styleId = new URL(request.url).searchParams.get("style") ?? "";
  const artists = await listArtists(styleId);
  return Response.json({ artists });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app === "setlist") return Response.json({ error: "Setlist no usa el catálogo de artistas." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { name?: string; styleIds?: string[] } | null;
  const name = body?.name?.trim() ?? "";
  const styleIds = [...new Set((body?.styleIds ?? []).map((id) => id.trim()).filter(Boolean))];
  if (name.length < 1 || name.length > 120) {
    return Response.json({ error: "El artista es obligatorio." }, { status: 400 });
  }
  if (styleIds.length === 0) {
    return Response.json({ error: "Elige al menos un estilo." }, { status: 400 });
  }
  const styles = await sql<{ id: string }>(
    `select id from styles where id in (${styleIds.map((_, index) => `$${index + 1}`).join(", ")})`,
    styleIds,
  );
  if (styles.length !== styleIds.length) {
    return Response.json({ error: "Hay un estilo que no está creado." }, { status: 400 });
  }
  const existing = await sql<{ id: string }>("select id from artists where lower(name) = lower($1)", [name]);
  if (existing[0]) return Response.json({ error: "Ese artista ya está creado." }, { status: 409 });
  const id = newId("artist");
  await sql("insert into artists (id, name) values ($1, $2)", [id, name]);
  for (const styleId of styleIds) {
    await sql("insert into artist_styles (artist_id, style_id) values ($1, $2)", [id, styleId]);
  }
  return Response.json({ id }, { status: 201 });
}
