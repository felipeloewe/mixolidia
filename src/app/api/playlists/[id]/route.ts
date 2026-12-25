import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";
import { collectionVisible, versionVisible } from "@/lib/access";
import type { Space } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function load(id: string) {
  const playlists = await sql<{ id: string; name: string }>(
    "select id, name from playlists where id = $1",
    [id],
  );
  const playlist = playlists[0];
  if (!playlist) return null;
  const items = await sql(
    `select i.id, i.position, i.version_id, v.name as version_name, w.id as work_id,
            w.title as work_title, coalesce(a.name, w.artist) as work_artist
       from playlist_items i
       join versions v on v.id = i.version_id
       join works w on w.id = v.work_id
       left join artists a on a.id = w.artist_id
      where i.playlist_id = $1
        and w.status = 'active'
      order by i.position asc`,
    [id],
  );
  return { ...playlist, items };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await collectionVisible("playlists", id, auth.space))) {
    return Response.json({ error: "No está esa playlist." }, { status: 404 });
  }
  const playlist = await load(id);
  if (!playlist) return Response.json({ error: "No está esa playlist." }, { status: 404 });
  return Response.json({ playlist });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await collectionVisible("playlists", id, auth.space))) {
    return Response.json({ error: "No está esa playlist." }, { status: 404 });
  }
  const playlist = await load(id);
  if (!playlist) return Response.json({ error: "No está esa playlist." }, { status: 404 });
  const space: Space = auth.space;
  const body = (await request.json().catch(() => null)) as
    | { versionId?: string; itemId?: string; direction?: "up" | "down"; remove?: boolean }
    | null;

  if (body?.remove && body.itemId) {
    await sql("delete from playlist_items where id = $1 and playlist_id = $2", [body.itemId, id]);
    return Response.json({ ok: true });
  }

  if (body?.itemId && (body.direction === "up" || body.direction === "down")) {
    const items = await sql<{ id: string; position: number }>(
      "select id, position from playlist_items where playlist_id = $1 order by position asc",
      [id],
    );
    const index = items.findIndex((item) => item.id === body.itemId);
    const swapWith = body.direction === "up" ? index - 1 : index + 1;
    if (index >= 0 && swapWith >= 0 && swapWith < items.length) {
      const current = items[index];
      const other = items[swapWith];
      await sql("update playlist_items set position = $2 where id = $1", [current.id, other.position]);
      await sql("update playlist_items set position = $2 where id = $1", [other.id, current.position]);
    }
    return Response.json({ ok: true });
  }

  const versionId = body?.versionId ?? "";
  if (!(await versionVisible(versionId, space))) return Response.json({ error: "Elige una versión." }, { status: 400 });
  const max = await sql<{ n: number | null }>(
    "select max(position) as n from playlist_items where playlist_id = $1",
    [id],
  );
  await sql(
    "insert into playlist_items (id, playlist_id, version_id, position) values ($1, $2, $3, $4)",
    [newId("pli"), id, versionId, (max[0]?.n ?? -1) + 1],
  );
  return Response.json({ ok: true });
}
