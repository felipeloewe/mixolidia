import { workVisible } from "@/lib/access";
import {
  aiodeMock,
  aiodeReady,
  downloadGenerated,
  INSTRUMENT_LABEL,
  isInstrument,
  mockInstrument,
  readAccompaniment,
  startAccompaniment,
  toWav,
  uploadAudio,
} from "@/lib/aiode";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { newId } from "@/lib/ids";
import { MAX_TRACKS } from "@/lib/multitrack";
import { jobSpace, readSpaceKeys } from "@/lib/space-keys";

export const dynamic = "force-dynamic";

type Job = {
  id: string;
  remote_job_id: string;
  status: string;
  error: string;
  instrument: string;
  track_name: string;
  owner_kind: string;
  owner_id: string;
};

type TrackAudio = {
  id: string;
  name: string;
  file_name: string;
  mime_type: string;
  audio: Buffer;
};

function publicJob(job: Job | undefined) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    error: job.status === "failed" ? job.error : "",
    instrument: job.instrument,
    trackName: job.track_name,
  };
}

async function latestJob(workId: string): Promise<Job | undefined> {
  const rows = await sql<Job>(
    "select id, remote_job_id, status, error, instrument, track_name, owner_kind, owner_id from accompany_jobs where work_id = $1 order by created_at desc limit 1",
    [workId],
  );
  return rows[0];
}

async function guardSetlist(request: Request, id: string) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (auth.app !== "setlist") return Response.json({ error: "Sumar instrumentos está en Setlist." }, { status: 404 });
  if (!(await workVisible(id, auth.space, auth.app))) return Response.json({ error: "No está esa canción." }, { status: 404 });
  return auth;
}

async function saveTrack(workId: string, name: string, fileName: string, mime: string, bytes: Buffer): Promise<void> {
  const count = await sql<{ n: number }>("select count(*) as n from work_tracks where work_id = $1", [workId]);
  const position = Number(count[0]?.n ?? 0);
  if (position >= MAX_TRACKS) throw new Error("Esta canción ya tiene 10 pistas.");
  await sql(
    `insert into work_tracks
      (id, work_id, name, file_name, mime_type, byte_size, audio, position, volume, muted, is_sample)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 1, false, false)`,
    [newId("trk"), workId, name, fileName, mime, bytes.length, bytes, position],
  );
}

async function finishJob(workId: string, job: Job, key: string): Promise<Job> {
  if (job.status === "succeeded" || job.status === "failed" || job.status === "importing") return job;

  let bytes: Buffer;
  let mime: string;
  let fileName: string;
  const label = isInstrument(job.instrument) ? INSTRUMENT_LABEL[job.instrument] : "Instrumento";

  if (aiodeMock() && job.remote_job_id.startsWith("mock_")) {
    const claim = newId("clm");
    await sql(
      "update accompany_jobs set status = 'importing', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1 and status in ('queued', 'started')",
      [job.id, claim],
    );
    const claimed = await latestJob(workId);
    if (!claimed || claimed.error !== claim) return claimed ?? job;
    const mock = mockInstrument(isInstrument(job.instrument) ? job.instrument : "drums");
    bytes = mock.bytes;
    mime = mock.mime;
    fileName = mock.fileName;
  } else {
    if (!key) {
      const error = "Este espacio ya no tiene la conexión de Aiode.";
      await sql("update accompany_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, error]);
      return { ...job, status: "failed", error };
    }
    const remote = await readAccompaniment(key, job.remote_job_id);
    if (remote.status === "queued" || remote.status === "running" || remote.status === "finalizing" || remote.status === "cancel_requested") {
      const status = remote.status === "queued" ? "queued" : "started";
      if (status !== job.status) {
        await sql("update accompany_jobs set status = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, status]);
      }
      return { ...job, status };
    }
    if (remote.status !== "succeeded") {
      const error = remote.error || "Aiode no pudo generar el instrumento.";
      await sql("update accompany_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, error.slice(0, 240)]);
      return { ...job, status: "failed", error };
    }
    const claim = newId("clm");
    await sql(
      "update accompany_jobs set status = 'importing', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1 and status in ('queued', 'started')",
      [job.id, claim],
    );
    const claimed = await latestJob(workId);
    if (!claimed || claimed.error !== claim) return claimed ?? job;
    const url = remote.mp3Url || remote.audioUrl;
    if (!url) {
      const error = "Aiode no devolvió el audio del instrumento.";
      await sql("update accompany_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, error]);
      return { ...job, status: "failed", error };
    }
    const downloaded = await downloadGenerated(url);
    bytes = downloaded.bytes;
    mime = downloaded.mime.includes("mpeg") || downloaded.mime.includes("mp3") ? "audio/mpeg" : downloaded.mime || "audio/wav";
    fileName = `${label.toLowerCase()}.${mime === "audio/mpeg" ? "mp3" : "wav"}`;
  }

  await saveTrack(workId, label, fileName, mime, bytes);
  await sql(
    "update accompany_jobs set status = 'succeeded', error = '', track_name = $2, updated_at = CURRENT_TIMESTAMP where id = $1",
    [job.id, label],
  );
  return { ...job, status: "succeeded", error: "", track_name: label };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await guardSetlist(request, id);
  if (auth instanceof Response) return auth;

  const spaceKeys = await readSpaceKeys(auth.space);
  let job = await latestJob(id);
  if (job && (job.status === "queued" || job.status === "started")) {
    try {
      const owner = await jobSpace(job.owner_kind, job.owner_id, id, auth.space);
      const jobKeys = await readSpaceKeys(owner);
      job = await finishJob(id, job, jobKeys.aiode);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo terminar el instrumento.";
      await sql("update accompany_jobs set status = 'failed', error = $2, updated_at = CURRENT_TIMESTAMP where id = $1", [job.id, message.slice(0, 240)]);
      job = { ...job, status: "failed", error: message };
    }
  }
  return Response.json({ configured: aiodeReady(spaceKeys.aiode), job: publicJob(job) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await guardSetlist(request, id);
  if (auth instanceof Response) return auth;
  const spaceKeys = await readSpaceKeys(auth.space);
  if (!aiodeReady(spaceKeys.aiode)) {
    return Response.json({ error: "Este espacio todavía no tiene la conexión de Aiode." }, { status: 503 });
  }

  const current = await latestJob(id);
  if (current && (current.status === "queued" || current.status === "started" || current.status === "importing")) {
    return Response.json({ job: publicJob(current) });
  }

  const count = await sql<{ n: number }>("select count(*) as n from work_tracks where work_id = $1", [id]);
  if (Number(count[0]?.n ?? 0) >= MAX_TRACKS) {
    return Response.json({ error: "Esta canción ya tiene 10 pistas." }, { status: 409 });
  }
  if (Number(count[0]?.n ?? 0) < 1) {
    return Response.json({ error: "Primero graba o sube una pista." }, { status: 400 });
  }

  const form = await request.formData().catch(() => null);
  const instrument = String(form?.get("instrument") ?? "");
  const tempo = Math.round(Number(form?.get("tempo") ?? 120));
  if (!isInstrument(instrument)) return Response.json({ error: "Elige batería, bajo o teclas." }, { status: 400 });
  if (!Number.isFinite(tempo) || tempo < 40 || tempo > 240) {
    return Response.json({ error: "El tempo tiene que estar entre 40 y 240." }, { status: 400 });
  }

  const tracks = await sql<TrackAudio>(
    "select id, name, file_name, mime_type, audio from work_tracks where work_id = $1 order by position asc, created_at asc",
    [id],
  );

  try {
    const jobId = newId("acc");
    let remoteId = `mock_${jobId}`;
    if (!aiodeMock()) {
      const contextTracks: { id: string; url: string }[] = [];
      let durationMs = 0;
      for (const track of tracks) {
        const uploadedFile = form?.get(`wav_${track.id}`);
        let bytes = Buffer.isBuffer(track.audio) ? track.audio : Buffer.from(track.audio as unknown as Uint8Array);
        let mime = track.mime_type;
        let fileName = track.file_name;
        if (uploadedFile instanceof File && uploadedFile.size > 0) {
          bytes = Buffer.from(await uploadedFile.arrayBuffer());
          mime = "audio/wav";
          fileName = `${track.name}.wav`;
        }
        const wav = await toWav(bytes, mime, fileName);
        const uploaded = await uploadAudio(spaceKeys.aiode, wav, `${track.name}.wav`);
        contextTracks.push({ id: `ctx_${track.id}`, url: uploaded.url });
        durationMs = Math.max(durationMs, uploaded.durationMs);
      }
      if (durationMs < 3000) return Response.json({ error: "La pista tiene que durar al menos 3 segundos." }, { status: 400 });
      if (durationMs > 360000) return Response.json({ error: "La pista tiene que durar como máximo 6 minutos." }, { status: 400 });
      remoteId = await startAccompaniment(spaceKeys.aiode, {
        instrument,
        tempo,
        durationMs,
        context: contextTracks,
        idempotencyKey: jobId,
      });
    }
    await sql(
      "insert into accompany_jobs (id, work_id, remote_job_id, status, error, instrument, track_name, owner_kind, owner_id) values ($1, $2, $3, 'queued', '', $4, '', $5, $6)",
      [jobId, id, remoteId, instrument, auth.space.kind, auth.space.id],
    );
    return Response.json({ job: { id: jobId, status: "queued", error: "", instrument, trackName: "" } }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo empezar el instrumento.";
    return Response.json({ error: message }, { status: 502 });
  }
}
