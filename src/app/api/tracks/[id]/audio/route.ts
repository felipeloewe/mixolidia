import { trackVisible } from "@/lib/access";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { isKaraokeHost, requestHost } from "@/lib/hosts";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist" && !isKaraokeHost(requestHost(request))) {
    return new Response("El multitrack está en Setlist.", { status: 404 });
  }
  const { id } = await context.params;
  if (!(await trackVisible(id, auth.space, auth.app))) return new Response("No está esa pista.", { status: 404 });
  const rows = await sql<{ mime_type: string; audio: Buffer; file_name: string }>(
    "select mime_type, audio, file_name from work_tracks where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return new Response("No está esa pista.", { status: 404 });

  const audio = Buffer.isBuffer(row.audio) ? row.audio : Buffer.from(row.audio as unknown as Uint8Array);
  const size = audio.length;
  const range = request.headers.get("range");
  const headers = new Headers({
    "content-type": row.mime_type,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=3600",
    "content-disposition": `inline; filename="${row.file_name.replaceAll('"', "")}"`,
  });

  if (!range) {
    headers.set("content-length", String(size));
    return new Response(new Uint8Array(audio), { status: 200, headers });
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) return new Response("Rango inválido.", { status: 416 });
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const safeEnd = Math.min(end, size - 1);
  const chunk = audio.subarray(start, safeEnd + 1);
  headers.set("content-range", `bytes ${start}-${safeEnd}/${size}`);
  headers.set("content-length", String(chunk.length));
  return new Response(new Uint8Array(chunk), { status: 206, headers });
}
