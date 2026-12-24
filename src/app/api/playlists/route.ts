import { ready, sql } from "@/lib/db";
import { newId } from "@/lib/ids";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const playlists = await sql(
    `select p.id, p.name, count(i.id) as item_count
       from playlists p
       left join playlist_items i on i.playlist_id = p.id
      group by p.id, p.name, p.created_at
      order by p.created_at desc`,
  );
  return Response.json({ playlists });
}

export async function POST(request: Request) {
  await ready();
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = body?.name?.trim() ?? "";
  if (name.length < 1 || name.length > 80) {
    return Response.json({ error: "Ponle nombre a la playlist." }, { status: 400 });
  }
  const id = newId("pl");
  await sql("insert into playlists (id, name) values ($1, $2)", [id, name]);
  return Response.json({ id }, { status: 201 });
}
