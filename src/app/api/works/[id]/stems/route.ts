import { MAX_AUDIO_BYTES, normalizeMime, safeFileName } from "@/lib/audio";
import { workVisible } from "@/lib/access";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { newId } from "@/lib/ids";
import {
  collectStems,
  mockStems,
  musicAiMock,
  musicAiReady,
  readSeparation,
  startSeparation,
  uploadForSeparation,
  type SeparatedStem,
} from "@/lib/music-ai";
import { MAX_TRACKS } from "@/lib/multitrack";
import { jobSpace, readSpaceKeys } from "@/lib/space-keys";
import { isKaraokeHost, requestHost } from "@/lib/hosts";

function stemsAllowed(request: Request, app: string) {
  return app === "setlist" || isKaraokeHost(requestHost(request));
}

export const dynamic = "force-dynamic";

type StemJob = {
  id: string;
  remote_job_id: string;
  status: string;
  error: string;
  source_name: string;
  owner_kind: string;
  owner_id: string;
};

function publicJob(job: StemJob | undefined) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    error: job.status === "failed" ? job.error : "",
    sourceName: job.source_name,
  };
}

async function latestJob(workId: string): Promise<StemJob | undefined> {
  const rows = await sql<StemJob>(
    "select id, remote_job_id, status, error, source_name, owner_kind, owner_id from stem_jobs where work_id = $1 order by created_at desc limit 1",
    [workId],
  );
  return rows[0];
}

async function saveStems(workId: string, stems: SeparatedStem[]): Promise<string[]> {
  const count = await sql<{ n: number }>("select count(*) as n from work_tracks where work_id = $1", [workId]);
  let position = Number(count[0]?.n ?? 0);
  const saved: string[] = [];
  for (const stem of stems) {
    if (position >= MAX_TRACKS) break;
    const trackId = newId("trk");
    await sql(
      `insert into work_tracks
        (id, work_id, name, file_name, mime_type, byte_size, audio, position, volume, muted, is_sample)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 1, false, false)`,
      [trackId, workId, stem.name, stem.fileName, stem.mime, stem.bytes.length, stem.bytes, position],
    );
    saved.push(stem.name);
    position += 1;
  }
  return saved;
}

async function finishJob(workId: string, job: StemJob, key: string): Promise<StemJob> {
  if (job.status === "succeeded" || job.status === "failed" || job.status === "importing") return job;

  let stems: SeparatedStem[] = [];
  if (musicAiMock() && job.remote_job_id.startsWith("mock_")) {
    const claim = newId("clm");
    await sql(
      "update stem_jobs set status = 'importing', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1 and status in ('queued', 'started')",
      [job.id, claim],
    );
    const claimed = await latestJob(workId);
    if (!claimed || claimed.error !== claim) return claimed ?? job;
    stems = mockStems();
  } else {
    if (!key) {
      const error = "Este espacio ya no tiene la conexión de Music AI.";
      await sql("update stem_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, error]);
      return { ...job, status: "failed", error };
    }
    const remote = await readSeparation(key, job.remote_job_id);
    if (remote.status === "QUEUED" || remote.status === "STARTED") {
      const status = remote.status === "STARTED" ? "started" : "queued";
      if (status !== job.status) {
        await sql("update stem_jobs set status = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, status]);
      }
      return { ...job, status };
    }
    if (remote.status !== "SUCCEEDED") {
      const error = remote.error || "Music AI no pudo separar las pistas.";
      await sql("update stem_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, error.slice(0, 240)]);
      return { ...job, status: "failed", error };
    }
    const claim = newId("clm");
    await sql(
      "update stem_jobs set status = 'importing', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1 and status in ('queued', 'started')",
      [job.id, claim],
    );
    const claimed = await latestJob(workId);
    if (!claimed || claimed.error !== claim) return claimed ?? job;
    stems = await collectStems(remote.result);
  }

  if (stems.length === 0) {
    const error = "Music AI no devolvió pistas con audio.";
    await sql("update stem_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, error]);
    return { ...job, status: "failed", error };
  }
  await saveStems(workId, stems);
  await sql("update stem_jobs set status = 'succeeded', error = '', updated_at = CURRENT_TIMESTAMP where id = $1", [job.id]);
  return { ...job, status: "succeeded", error: "" };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (!stemsAllowed(request, auth.app)) return Response.json({ error: "La separación de pistas está en Setlist." }, { status: 404 });
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });

  const spaceKeys = await readSpaceKeys(auth.space);
  let job = await latestJob(id);
  if (job && (job.status === "queued" || job.status === "started")) {
    try {
      const owner = await jobSpace(job.owner_kind, job.owner_id, id, auth.space);
      const jobKeys = await readSpaceKeys(owner);
      job = await finishJob(id, job, jobKeys.musicAi);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo terminar la separación.";
      await sql("update stem_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, message.slice(0, 240)]);
      job = { ...job, status: "failed", error: message };
    }
  }
  return Response.json({ configured: musicAiReady(spaceKeys.musicAi), job: publicJob(job) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (!stemsAllowed(request, auth.app)) return Response.json({ error: "La separación de pistas está en Setlist." }, { status: 404 });
  const { id } = await context.params;
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });
  const spaceKeys = await readSpaceKeys(auth.space);
  if (!musicAiReady(spaceKeys.musicAi)) {
    return Response.json({ error: "Este espacio todavía no tiene la conexión de Music AI." }, { status: 503 });
  }

  const current = await latestJob(id);
  if (current && (current.status === "queued" || current.status === "started" || current.status === "importing")) {
    return Response.json({ job: publicJob(current) });
  }

  const count = await sql<{ n: number }>("select count(*) as n from work_tracks where work_id = $1", [id]);
  if (Number(count[0]?.n ?? 0) >= MAX_TRACKS) {
    return Response.json({ error: "Esta canción ya tiene 10 pistas." }, { status: 409 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Elige un archivo MP3 o WAV." }, { status: 400 });
  const fileName = safeFileName(file.name);
  const mime = normalizeMime(file.type, fileName);
  if (mime !== "audio/mpeg" && mime !== "audio/wav") {
    return Response.json({ error: "Para separar pistas, sube un MP3 o un WAV." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "El archivo tiene que pesar menos de 25 MB." }, { status: 400 });
  }

  try {
    const remoteId = musicAiMock()
      ? `mock_${newId("job")}`
      : await startSeparation(
        spaceKeys.musicAi,
        await uploadForSeparation(spaceKeys.musicAi, Buffer.from(await file.arrayBuffer()), mime, fileName),
        `Mixolidia ${fileName}`,
      );
    const jobId = newId("stm");
    await sql(
      "insert into stem_jobs (id, work_id, remote_job_id, status, error, source_name, owner_kind, owner_id) values ($1, $2, $3, 'queued', '', $4, $5, $6)",
      [jobId, id, remoteId, fileName, auth.space.kind, auth.space.id],
    );
    return Response.json({ job: { id: jobId, status: "queued", error: "", sourceName: fileName } }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo empezar la separación.";
    return Response.json({ error: message }, { status: 502 });
  }
}
