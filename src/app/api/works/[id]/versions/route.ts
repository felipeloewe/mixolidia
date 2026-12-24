import { MAX_AUDIO_BYTES, normalizeMime, safeFileName } from "@/lib/audio";
import { ready, sql } from "@/lib/db";
import { newId } from "@/lib/ids";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  await ready();
  const { id } = await context.params;
  const works = await sql("select id from works where id = $1", [id]);
  if (works.length === 0) return Response.json({ error: "No está esa canción." }, { status: 404 });

  const form = await request.formData().catch(() => null);
  if (!form) return Response.json({ error: "No llegó el archivo." }, { status: 400 });
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const file = form.get("file");
  if (!name) return Response.json({ error: "Ponle nombre a la versión." }, { status: 400 });
  if (!(file instanceof File)) return Response.json({ error: "Elige un archivo de audio." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "El archivo tiene que pesar menos de 25 MB." }, { status: 400 });
  }
  const fileName = safeFileName(file.name);
  const mime = normalizeMime(file.type, fileName);
  if (!mime) return Response.json({ error: "Ese formato de audio no se puede subir." }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());
  const versionId = newId("ver");
  await sql(
    `insert into versions
      (id, work_id, name, file_name, mime_type, duration_seconds, byte_size, audio, is_sample)
     values ($1, $2, $3, $4, $5, null, $6, $7, false)`,
    [versionId, id, name, fileName, mime, bytes.length, bytes],
  );
  return Response.json({ id: versionId }, { status: 201 });
}
