import { guard } from "@/lib/guard";
import { sql } from "@/lib/db";
import { deleteWork, loadManagedWork, restoreWork } from "@/lib/work-log";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const paused = await sql(
    `select w.id, w.title, coalesce(a.name, w.artist) as artist, w.is_sample
       from works w
       left join artists a on a.id = w.artist_id
      where w.status = 'paused'
        and (w.is_sample = true or w.owner_kind = '' or (w.owner_kind = $1 and w.owner_id = $2))
      order by w.title asc`,
    [auth.space.kind, auth.space.id],
  );
  const log = await sql(
    `select id, work_id, title, artist, action, actor_name, created_at
       from work_log
      where is_sample = true or owner_kind = '' or (owner_kind = $1 and owner_id = $2)
      order by created_at desc`,
    [auth.space.kind, auth.space.id],
  );
  return Response.json({ paused, log });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as { workId?: string; action?: string } | null;
  const work = await loadManagedWork(body?.workId ?? "", auth.space);
  if (!work || work.status !== "paused") {
    return Response.json({ error: "Esa canción no está en pausa." }, { status: 404 });
  }
  if (body?.action === "restore") {
    await restoreWork(work, auth.user);
    return Response.json({ ok: true });
  }
  if (body?.action === "delete") {
    await deleteWork(work, auth.user);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
}
