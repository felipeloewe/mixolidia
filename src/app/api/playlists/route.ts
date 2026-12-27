import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const playlists = await sql(
    `select p.id, p.name, count(w.id) as item_count
       from playlists p
       left join playlist_items i on i.playlist_id = p.id
       left join versions v on v.id = i.version_id
       left join works w on w.id = v.work_id and w.status = 'active'
      where p.status = 'active'
        and p.app = $3
        and (p.is_sample = true or p.owner_kind = '' or (p.owner_kind = $1 and p.owner_id = $2))
      group by p.id, p.name, p.created_at
      order by p.created_at desc`,
    [auth.space.kind, auth.space.id, auth.app],
  );
  return Response.json({ playlists });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = body?.name?.trim() ?? "";
  if (name.length < 1 || name.length > 80) {
    return Response.json({ error: "Ponle nombre a la playlist." }, { status: 400 });
  }
  const id = newId("pl");
  await sql("insert into playlists (id, name, owner_kind, owner_id, is_sample, app) values ($1, $2, $3, $4, false, $5)", [
    id,
    name,
    auth.space.kind,
    auth.space.id,
    auth.app,
  ]);
  return Response.json({ id }, { status: 201 });
}
