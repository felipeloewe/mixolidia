import { MAX_AUDIO_BYTES, normalizeMime, safeFileName } from "@/lib/audio";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";
import { workVisible } from "@/lib/access";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });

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
