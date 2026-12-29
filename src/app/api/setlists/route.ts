import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const setlists = await sql(
    `select s.id, s.name, s.venue, s.show_date, count(w.id) as item_count
       from setlists s
       left join setlist_items i on i.setlist_id = s.id
       left join versions v on v.id = i.version_id
       left join works w on w.id = v.work_id and w.status = 'active'
      where s.app = $3
        and (s.is_sample = true or s.owner_kind = '' or (s.owner_kind = $1 and s.owner_id = $2))
      group by s.id, s.name, s.venue, s.show_date, s.created_at
      order by s.show_date is null, s.show_date desc, s.created_at desc`,
    [auth.space.kind, auth.space.id, auth.app],
  );
  return Response.json({ setlists });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as
    | { name?: string; venue?: string; showDate?: string; notes?: string }
    | null;
  const name = body?.name?.trim() ?? "";
  if (name.length < 1 || name.length > 80) {
    return Response.json({ error: "Ponle nombre al setlist." }, { status: 400 });
  }
  const id = newId("sl");
  const rawDate = body?.showDate?.trim() ?? "";
  if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return Response.json({ error: "La fecha tiene que ser un día válido." }, { status: 400 });
  }
  const showDate = rawDate || null;
  await sql(
    "insert into setlists (id, name, venue, show_date, notes, owner_kind, owner_id, is_sample, app) values ($1, $2, $3, $4, $5, $6, $7, false, $8)",
    [id, name, (body?.venue ?? "").trim().slice(0, 80), showDate, (body?.notes ?? "").trim().slice(0, 500), auth.space.kind, auth.space.id, auth.app],
  );
  return Response.json({ id }, { status: 201 });
}
