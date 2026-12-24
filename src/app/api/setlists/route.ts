import { ready, sql } from "@/lib/db";
import { newId } from "@/lib/ids";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const setlists = await sql(
    `select s.id, s.name, s.venue, s.show_date, count(i.id) as item_count
       from setlists s
       left join setlist_items i on i.setlist_id = s.id
      group by s.id, s.name, s.venue, s.show_date, s.created_at
      order by s.show_date is null, s.show_date desc, s.created_at desc`,
  );
  return Response.json({ setlists });
}

export async function POST(request: Request) {
  await ready();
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
    "insert into setlists (id, name, venue, show_date, notes) values ($1, $2, $3, $4, $5)",
    [id, name, (body?.venue ?? "").trim().slice(0, 80), showDate, (body?.notes ?? "").trim().slice(0, 500)],
  );
  return Response.json({ id }, { status: 201 });
}
