import { listStyles } from "@/lib/queries";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app === "setlist") return Response.json({ error: "Setlist no usa estilos." }, { status: 404 });
  const styles = await listStyles();
  return Response.json({ styles });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app === "setlist") return Response.json({ error: "Setlist no usa estilos." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = body?.name?.trim() ?? "";
  if (name.length < 1 || name.length > 80) {
    return Response.json({ error: "El estilo es obligatorio." }, { status: 400 });
  }
  const existing = await sql<{ id: string }>("select id from styles where lower(name) = lower($1)", [name]);
  if (existing[0]) return Response.json({ error: "Ese estilo ya está creado." }, { status: 409 });
  const id = newId("style");
  await sql("insert into styles (id, name) values ($1, $2)", [id, name]);
  return Response.json({ id }, { status: 201 });
}
