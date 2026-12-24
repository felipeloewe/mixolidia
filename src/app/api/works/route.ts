import { listWorks } from "@/lib/queries";
import { ready, sql } from "@/lib/db";
import { newId } from "@/lib/ids";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const works = await listWorks(query);
  return Response.json({ works });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | { title?: string; artist?: string; notes?: string }
    | null;
  await ready();
  const title = body?.title?.trim() ?? "";
  if (title.length < 1 || title.length > 120) {
    return Response.json({ error: "El título es obligatorio." }, { status: 400 });
  }
  const artist = (body?.artist ?? "").trim().slice(0, 120);
  const notes = (body?.notes ?? "").trim().slice(0, 500);
  const id = newId("work");
  await sql(
    "insert into works (id, title, artist, notes, is_sample) values ($1, $2, $3, $4, false)",
    [id, title, artist, notes],
  );
  return Response.json({ id }, { status: 201 });
}
