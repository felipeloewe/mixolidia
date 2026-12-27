import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";
import { collectionVisible, versionVisible } from "@/lib/access";
import type { Space } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function load(id: string) {
  const setlists = await sql<{
    id: string;
    name: string;
    venue: string;
    show_date: string | null;
    notes: string;
  }>("select id, name, venue, show_date, notes from setlists where id = $1", [id]);
  const setlist = setlists[0];
  if (!setlist) return null;
  const items = await sql(
    `select i.id, i.position, i.stage_note, i.version_id, v.name as version_name,
            v.duration_seconds, w.id as work_id, w.title as work_title, coalesce(a.name, w.artist) as work_artist
       from setlist_items i
       join versions v on v.id = i.version_id
       join works w on w.id = v.work_id
       left join artists a on a.id = w.artist_id
      where i.setlist_id = $1
        and w.status = 'active'
      order by i.position asc`,
    [id],
  );
  return { ...setlist, items };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await collectionVisible("setlists", id, auth.space, auth.app))) {
    return Response.json({ error: "No está ese setlist." }, { status: 404 });
  }
  const setlist = await load(id);
  if (!setlist) return Response.json({ error: "No está ese setlist." }, { status: 404 });
  return Response.json({ setlist });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await collectionVisible("setlists", id, auth.space, auth.app))) {
    return Response.json({ error: "No está ese setlist." }, { status: 404 });
  }
  const setlist = await load(id);
  if (!setlist) return Response.json({ error: "No está ese setlist." }, { status: 404 });
  const space: Space = auth.space;
  const body = (await request.json().catch(() => null)) as
    | {
        versionId?: string;
        stageNote?: string;
        itemId?: string;
        direction?: "up" | "down";
        remove?: boolean;
      }
    | null;

  if (body?.remove && body.itemId) {
    await sql("delete from setlist_items where id = $1 and setlist_id = $2", [body.itemId, id]);
    return Response.json({ ok: true });
  }

  if (body?.itemId && body.stageNote !== undefined && !body.direction && !body.remove) {
    await sql("update setlist_items set stage_note = $3 where id = $1 and setlist_id = $2", [
      body.itemId,
      id,
      body.stageNote.trim().slice(0, 240),
    ]);
    return Response.json({ ok: true });
  }

  if (body?.itemId && (body.direction === "up" || body.direction === "down")) {
    const items = await sql<{ id: string; position: number }>(
      "select id, position from setlist_items where setlist_id = $1 order by position asc",
      [id],
    );
    const index = items.findIndex((item) => item.id === body.itemId);
    const swapWith = body.direction === "up" ? index - 1 : index + 1;
    if (index >= 0 && swapWith >= 0 && swapWith < items.length) {
      const current = items[index];
      const other = items[swapWith];
      await sql("update setlist_items set position = $2 where id = $1", [current.id, other.position]);
      await sql("update setlist_items set position = $2 where id = $1", [other.id, current.position]);
    }
    return Response.json({ ok: true });
  }

  const versionId = body?.versionId ?? "";
  if (!(await versionVisible(versionId, space, auth.app))) return Response.json({ error: "Elige una versión." }, { status: 400 });
  const max = await sql<{ n: number | null }>(
    "select max(position) as n from setlist_items where setlist_id = $1",
    [id],
  );
  await sql(
    "insert into setlist_items (id, setlist_id, version_id, position, stage_note) values ($1, $2, $3, $4, $5)",
    [newId("sli"), id, versionId, (max[0]?.n ?? -1) + 1, (body?.stageNote ?? "").trim().slice(0, 240)],
  );
  return Response.json({ ok: true });
}
