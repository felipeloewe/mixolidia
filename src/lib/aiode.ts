import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API = "https://build-api.aiode.com";
export const MAX_GENERATED_BYTES = 120 * 1024 * 1024;

export type AccompanyInstrument = "drums" | "bass" | "keys";

export const INSTRUMENT_LABEL: Record<AccompanyInstrument, string> = {
  drums: "Batería",
  bass: "Bajo",
  keys: "Teclas",
};

const INSTRUMENT_WORDS: Record<AccompanyInstrument, string[]> = {
  drums: ["drum", "bater", "percussion", "percusion"],
  bass: ["bass", "bajo"],
  keys: ["key", "piano", "tecla", "synth"],
};

type CatalogModel = { model_id?: string; name?: string; description?: string };

export function aiodeKey(): string {
  return process.env.AIODE_API_KEY?.trim() || process.env.AOP_API_KEY?.trim() || "";
}

export function aiodeMock(): boolean {
  return process.env.AIODE_MOCK === "1" && process.env.NODE_ENV !== "production";
}

export function aiodeReady(): boolean {
  return aiodeKey() !== "" || aiodeMock();
}

export function isInstrument(value: string): value is AccompanyInstrument {
  return value === "drums" || value === "bass" || value === "keys";
}

function headers(key: string, extra?: HeadersInit): HeadersInit {
  return {
    Authorization: `Bearer ${key}`,
    "User-Agent": "Mixolidia/1.0",
    ...(extra ?? {}),
  };
}

async function aiodeFetch(path: string, key: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API}${path}`, {
    ...init,
    headers: { ...headers(key), ...(init?.headers ?? {}) },
  });
}

async function readError(response: Response, fallback: string): Promise<string> {
  const data = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
  return data?.message || data?.error || fallback;
}

export async function toWav(bytes: Buffer, mime: string, fileName: string): Promise<Buffer> {
  if (mime.includes("wav") || fileName.toLowerCase().endsWith(".wav")) return bytes;
  const dir = await mkdtemp(join(tmpdir(), "mixo-aiode-"));
  const input = join(dir, "in");
  const output = join(dir, "out.wav");
  try {
    await writeFile(input, bytes);
    await new Promise<void>((resolve, reject) => {
      const child = spawn("ffmpeg", ["-y", "-i", input, "-ac", "1", "-ar", "44100", output], { stdio: "ignore" });
      child.on("error", reject);
      child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg"))));
    });
    const wav = await readFile(output);
    if (wav.length < 44) throw new Error("empty");
    return wav;
  } catch {
    throw new Error("No se pudo convertir esa pista a WAV para Aiode.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function uploadAudio(bytes: Buffer, fileName: string): Promise<{ url: string; durationMs: number }> {
  const key = aiodeKey();
  const response = await aiodeFetch(`/v1/uploads?filename=${encodeURIComponent(fileName)}`, key, {
    method: "POST",
    headers: { "Content-Type": "audio/wav" },
    body: new Uint8Array(bytes),
  });
  if (!response.ok) throw new Error(await readError(response, "Aiode no pudo recibir la pista."));
  const data = (await response.json()) as { url?: string; duration_ms?: number; status?: string };
  if (!data.url || data.status !== "ready") throw new Error("Aiode no dejó la pista lista.");
  return { url: data.url, durationMs: Number(data.duration_ms ?? 0) };
}

async function listModels(): Promise<CatalogModel[]> {
  const response = await aiodeFetch("/v1/catalog/providers/aiode/models", aiodeKey());
  if (!response.ok) throw new Error(await readError(response, "Aiode no entregó los instrumentos."));
  const data = (await response.json()) as { data?: CatalogModel[] };
  return Array.isArray(data.data) ? data.data : [];
}

export async function modelFor(instrument: AccompanyInstrument): Promise<string> {
  const models = await listModels();
  const words = INSTRUMENT_WORDS[instrument];
  const match = models.find((model) => {
    const text = `${model.name ?? ""} ${model.description ?? ""}`.toLowerCase();
    return words.some((word) => text.includes(word));
  });
  if (!match?.model_id) throw new Error(`Aiode no tiene un modelo para ${INSTRUMENT_LABEL[instrument].toLowerCase()}.`);
  return match.model_id;
}

export async function startAccompaniment(input: {
  instrument: AccompanyInstrument;
  tempo: number;
  durationMs: number;
  context: { id: string; url: string }[];
  idempotencyKey: string;
}): Promise<string> {
  const modelId = await modelFor(input.instrument);
  const body = {
    provider: "aiode",
    format: "mp3",
    project_settings: {
      tempo: input.tempo,
      time_signature: [4, 4],
    },
    tracks: [
      ...input.context.map((track) => ({
        id: track.id,
        type: "playback",
        takes: [
          {
            id: `${track.id}_take`,
            start_time: 0,
            needs_generating: false,
            audio_url: track.url,
          },
        ],
      })),
      {
        id: `gen_${input.instrument}`,
        type: "generated",
        model_id: modelId,
        takes: [
          {
            id: `take_${input.instrument}`,
            start_time: 0,
            end_time: input.durationMs,
            needs_generating: true,
          },
        ],
      },
    ],
  };
  const response = await aiodeFetch("/v1/music/stem-generation/requests", aiodeKey(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await readError(response, "Aiode no pudo empezar el instrumento."));
  const data = (await response.json()) as { request_id?: string };
  if (!data.request_id) throw new Error("Aiode no entregó el trabajo.");
  return data.request_id;
}

export type AiodeStatus = {
  status: string;
  error: string;
  audioUrl: string;
  mp3Url: string;
};

export async function readAccompaniment(requestId: string): Promise<AiodeStatus> {
  const response = await aiodeFetch(`/v1/music/requests/${encodeURIComponent(requestId)}`, aiodeKey());
  if (!response.ok) throw new Error(await readError(response, "No se pudo leer el trabajo de Aiode."));
  const data = (await response.json()) as {
    status?: string;
    error_message?: string;
    result?: { takes?: { generated_audio_url?: string; generated_mp3_url?: string; needs_generating?: boolean }[] };
  };
  const takes = data.result?.takes ?? [];
  const generated = takes.find((take) => take.generated_mp3_url || take.generated_audio_url) ?? takes[takes.length - 1];
  return {
    status: data.status ?? "",
    error: data.error_message ?? "",
    audioUrl: generated?.generated_audio_url ?? "",
    mp3Url: generated?.generated_mp3_url ?? "",
  };
}

export async function downloadGenerated(url: string): Promise<{ bytes: Buffer; mime: string }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("No se pudo bajar el instrumento generado.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 2048 || bytes.length > MAX_GENERATED_BYTES) {
    throw new Error("El instrumento generado no se pudo guardar.");
  }
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim() || "audio/wav";
  return { bytes, mime };
}

function toneWav(freq: number, seconds = 2): Buffer {
  const sampleRate = 22050;
  const samples = sampleRate * seconds;
  const data = Buffer.alloc(44 + samples * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + samples * 2, 4);
  data.write("WAVE", 8);
  data.write("fmt ", 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 8000);
    data.writeInt16LE(sample, 44 + i * 2);
  }
  return data;
}

export function mockInstrument(instrument: AccompanyInstrument): { bytes: Buffer; mime: string; fileName: string } {
  const freq = instrument === "bass" ? 98 : instrument === "drums" ? 140 : 262;
  const name = INSTRUMENT_LABEL[instrument];
  return { bytes: toneWav(freq), mime: "audio/wav", fileName: `${name.toLowerCase()}.wav` };
}
