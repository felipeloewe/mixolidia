import { workVisible } from "@/lib/access";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { newId } from "@/lib/ids";
import { applyMessage, clipMemory, emptyMemory, studioReply, type StudioMemory } from "@/lib/studio";

export const dynamic = "force-dynamic";

type StudioRow = StudioMemory & { work_id: string };
type VersionRow = StudioMemory & { id: string; name: string; created_at: string };
type MessageRow = { id: string; role: string; body: string; created_at: string };

async function loadMemory(workId: string): Promise<StudioMemory> {
  const rows = await sql<StudioRow>(
    "select idea, lyrics, style, likes, help from song_studios where work_id = $1",
    [workId],
  );
  return rows[0] ? clipMemory(rows[0]) : emptyMemory();
}

async function saveMemory(workId: string, memory: StudioMemory): Promise<void> {
  const current = await sql<{ work_id: string }>("select work_id from song_studios where work_id = $1", [workId]);
  if (current[0]) {
    await sql(
      "update song_studios set idea = $2, lyrics = $3, style = $4, likes = $5, help = $6, updated_at = CURRENT_TIMESTAMP where work_id = $1",
      [workId, memory.idea, memory.lyrics, memory.style, memory.likes, memory.help],
    );
    return;
  }
  await sql(
    "insert into song_studios (work_id, idea, lyrics, style, likes, help) values ($1, $2, $3, $4, $5, $6)",
    [workId, memory.idea, memory.lyrics, memory.style, memory.likes, memory.help],
  );
}

async function studioPayload(workId: string) {
  const [memory, versions, messages] = await Promise.all([
    loadMemory(workId),
    sql<VersionRow>(
      "select id, name, idea, lyrics, style, likes, help, created_at from song_studio_versions where work_id = $1 order by created_at desc",
      [workId],
    ),
    sql<MessageRow>(
      "select id, role, body, created_at from song_studio_messages where work_id = $1 order by created_at asc",
      [workId],
    ),
  ]);
  return { memory, versions, messages };
}

async function guardSetlist(request: Request, id: string) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist") return Response.json({ error: "El estudio está en Setlist." }, { status: 404 });
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });
  return auth;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await guardSetlist(request, id);
  if (auth instanceof Response) return auth;
  return Response.json(await studioPayload(id));
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await guardSetlist(request, id);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as Partial<StudioMemory> | null;
  const memory = clipMemory(body ?? {});
  await saveMemory(id, memory);
  return Response.json(await studioPayload(id));
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await guardSetlist(request, id);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as
    | { action?: string; message?: string; name?: string; versionId?: string }
    | null;

  if (body?.action === "version") {
    const name = (body.name ?? "").trim().slice(0, 80);
    if (!name) return Response.json({ error: "Ponle nombre a esta versión." }, { status: 400 });
    const memory = await loadMemory(id);
    await sql(
      `insert into song_studio_versions (id, work_id, name, idea, lyrics, style, likes, help)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [newId("stv"), id, name, memory.idea, memory.lyrics, memory.style, memory.likes, memory.help],
    );
    return Response.json(await studioPayload(id), { status: 201 });
  }

  if (body?.action === "restore") {
    const versionId = body.versionId?.trim() ?? "";
    const rows = await sql<VersionRow>(
      "select id, name, idea, lyrics, style, likes, help, created_at from song_studio_versions where id = $1 and work_id = $2",
      [versionId, id],
    );
    if (!rows[0]) return Response.json({ error: "No está esa versión." }, { status: 404 });
    await saveMemory(id, clipMemory(rows[0]));
    return Response.json(await studioPayload(id));
  }

  if (body?.action === "message") {
    const message = (body.message ?? "").trim().slice(0, 2000);
    if (!message) return Response.json({ error: "Escribe un mensaje." }, { status: 400 });
    const current = await loadMemory(id);
    const applied = applyMessage(current, message);
    if (applied.changed.length > 0) await saveMemory(id, applied.memory);
    const tracks = await sql<{ name: string }>(
      "select name from work_tracks where work_id = $1 order by position asc, created_at asc",
      [id],
    );
    const reply = studioReply(applied.memory, tracks.map((track) => track.name), applied.changed);
    await sql("insert into song_studio_messages (id, work_id, role, body) values ($1, $2, 'user', $3)", [newId("stm"), id, message]);
    await sql("insert into song_studio_messages (id, work_id, role, body) values ($1, $2, 'studio', $3)", [newId("stm"), id, reply]);
    return Response.json(await studioPayload(id));
  }

  return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
}
