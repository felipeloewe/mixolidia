import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API = "https://api.music.ai/v1";
export const MAX_STEM_BYTES = 120 * 1024 * 1024;

const STEM_LABELS: Record<string, string> = {
  vocals: "Voz",
  vocal: "Voz",
  bass: "Bajo",
  drums: "Batería",
  drum: "Batería",
  guitars: "Guitarra",
  guitar: "Guitarra",
  keys: "Teclas",
  piano: "Piano",
  strings: "Cuerdas",
  wind: "Vientos",
  other: "Otros",
  accompaniments: "Acompañamiento",
  accompaniment: "Acompañamiento",
  instrumental: "Instrumental",
};

const STEM_ORDER = ["vocals", "vocal", "bass", "drums", "drum", "guitars", "guitar", "keys", "piano", "strings", "wind", "other", "accompaniments", "accompaniment", "instrumental"];

export type SeparatedStem = {
  key: string;
  name: string;
  fileName: string;
  mime: string;
  bytes: Buffer;
};

type Workflow = { slug?: string; name?: string; description?: string };

export function musicAiKey(): string {
  return process.env.MUSIC_AI_API_KEY?.trim() ?? "";
}

export function musicAiMock(): boolean {
  return process.env.MUSIC_AI_MOCK === "1" && process.env.NODE_ENV !== "production";
}

export function musicAiReady(): boolean {
  return musicAiKey() !== "" || musicAiMock();
}

function headers(key: string): HeadersInit {
  return {
    Authorization: key,
    "User-Agent": "Mixolidia/1.0",
  };
}

async function musicFetch(path: string, key: string, init?: RequestInit): Promise<Response> {
  return fetch(`${API}${path}`, {
    ...init,
    headers: { ...headers(key), ...(init?.headers ?? {}) },
  });
}

export async function uploadForSeparation(bytes: Buffer, mime: string, fileName: string): Promise<string> {
  const key = musicAiKey();
  const signed = await musicFetch("/upload", key);
  if (!signed.ok) throw new Error("Music AI no entregó el permiso para subir el archivo.");
  const data = (await signed.json()) as { uploadUrl?: string; downloadUrl?: string };
  if (!data.uploadUrl || !data.downloadUrl) throw new Error("Music AI no entregó la URL de subida.");
  const uploaded = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": mime || "application/octet-stream" },
    body: new Uint8Array(bytes),
  });
  if (!uploaded.ok) throw new Error(`No se pudo subir ${fileName} a Music AI.`);
  return data.downloadUrl;
}

function workflowScore(workflow: Workflow): number {
  const text = `${workflow.slug ?? ""} ${workflow.name ?? ""} ${workflow.description ?? ""}`.toLowerCase();
  if (text.includes("musical") && text.includes("stem")) return 4;
  if (text.includes("stem separation") || text.includes("separate stems") || text.includes("stems-musical")) return 3;
  if (text.includes("stem") && !text.includes("vocal") && !text.includes("accompan")) return 2;
  if (text.includes("stems-vocals-accompaniment") || (text.includes("vocal") && text.includes("accompan"))) return 1;
  return 0;
}

async function listWorkflows(key: string): Promise<Workflow[]> {
  const response = await musicFetch("/workflow?page=0&size=100", key);
  if (!response.ok) return [];
  const data = (await response.json()) as { workflows?: Workflow[] } | Workflow[];
  return Array.isArray(data) ? data : (data.workflows ?? []);
}

async function createJob(key: string, workflow: string, inputUrl: string, name: string): Promise<string> {
  const attempts = [{ inputUrl }, { inputFileUrl: inputUrl }];
  let last = "Music AI no aceptó el trabajo de separación.";
  for (const params of attempts) {
    const response = await musicFetch("/job", key, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, workflow, params }),
    });
    const data = (await response.json().catch(() => null)) as { id?: string; message?: string; error?: string } | null;
    if (response.ok && data?.id) return data.id;
    last = data?.message || data?.error || last;
    if (response.status === 404) break;
  }
  throw new Error(last);
}

export async function startSeparation(inputUrl: string, name: string): Promise<string> {
  const key = musicAiKey();
  const forced = process.env.MUSIC_AI_WORKFLOW?.trim() ?? "";
  if (forced) return createJob(key, forced, inputUrl, name);

  const workflows = await listWorkflows(key);
  const ranked = workflows
    .map((workflow) => ({ workflow, score: workflowScore(workflow) }))
    .filter((item) => item.score > 0 && item.workflow.slug)
    .sort((a, b) => b.score - a.score);
  const candidates = [
    ...ranked.map((item) => item.workflow.slug as string),
    "music-ai/musical-stems",
    "music-ai/stems-musical",
    "music-ai/stem-separation-suite",
    "music-ai/stems-vocals-accompaniment",
  ];
  const seen = new Set<string>();
  let last = "Music AI no tiene un flujo de separación disponible.";
  for (const slug of candidates) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    try {
      return await createJob(key, slug, inputUrl, name);
    } catch (error) {
      last = error instanceof Error ? error.message : last;
    }
  }
  throw new Error(last);
}

export async function readSeparation(jobId: string): Promise<{
  status: string;
  result: Record<string, string>;
  error: string;
}> {
  const response = await musicFetch(`/job/${encodeURIComponent(jobId)}`, musicAiKey());
  const data = (await response.json().catch(() => null)) as {
    status?: string;
    result?: Record<string, unknown> | null;
    error?: { message?: string; title?: string } | null;
  } | null;
  if (!response.ok || !data?.status) throw new Error("No se pudo leer el estado de la separación.");
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(data.result ?? {})) {
    if (typeof value === "string" && /^https:\/\//.test(value)) result[key] = value;
  }
  return {
    status: data.status,
    result,
    error: data.error?.message || data.error?.title || "",
  };
}

function stemKey(label: string): string {
  return label.toLowerCase().replace(/[^a-z]+/g, "");
}

export function orderedStemEntries(result: Record<string, string>): { key: string; url: string; name: string }[] {
  const entries = Object.entries(result).map(([label, url]) => {
    const key = stemKey(label);
    return { key, url, name: STEM_LABELS[key] ?? label.slice(0, 80) };
  });
  return entries.sort((a, b) => {
    const left = STEM_ORDER.indexOf(a.key);
    const right = STEM_ORDER.indexOf(b.key);
    return (left === -1 ? 99 : left) - (right === -1 ? 99 : right);
  });
}

async function downloadStem(url: string): Promise<{ bytes: Buffer; mime: string }> {
  const response = await fetch(url, { headers: { "User-Agent": "Mixolidia/1.0" } });
  if (!response.ok) throw new Error("No se pudo descargar una pista separada.");
  const bytes = Buffer.from(await response.arrayBuffer());
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim() || "audio/wav";
  return { bytes, mime };
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg"))));
  });
}

async function compressStem(bytes: Buffer, mime: string): Promise<{ bytes: Buffer; mime: string; ext: string }> {
  if (mime.includes("mpeg") || mime.includes("mp3")) return { bytes, mime: "audio/mpeg", ext: "mp3" };
  const dir = await mkdtemp(join(tmpdir(), "mixo-stem-"));
  const input = join(dir, "stem-in");
  const output = join(dir, "stem.mp3");
  try {
    await writeFile(input, bytes);
    await runFfmpeg(["-y", "-i", input, "-codec:a", "libmp3lame", "-b:a", "192k", output]);
    const compressed = await readFile(output);
    if (compressed.length > 0) return { bytes: compressed, mime: "audio/mpeg", ext: "mp3" };
  } catch {
    // Keep the original stem when the server cannot convert it.
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  const ext = mime.includes("wav") ? "wav" : "audio";
  return { bytes, mime: mime || "audio/wav", ext };
}

export async function collectStems(result: Record<string, string>): Promise<SeparatedStem[]> {
  const stems: SeparatedStem[] = [];
  for (const entry of orderedStemEntries(result)) {
    const downloaded = await downloadStem(entry.url);
    if (downloaded.bytes.length < 2048) continue;
    const stored = await compressStem(downloaded.bytes, downloaded.mime);
    if (stored.bytes.length > MAX_STEM_BYTES) continue;
    stems.push({
      key: entry.key,
      name: entry.name,
      fileName: `${entry.name.toLowerCase()}.${stored.ext}`,
      mime: stored.mime,
      bytes: stored.bytes,
    });
  }
  return stems;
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

export function mockStems(): SeparatedStem[] {
  return [
    { key: "vocals", name: "Voz", freq: 294 },
    { key: "bass", name: "Bajo", freq: 98 },
    { key: "drums", name: "Batería", freq: 140 },
    { key: "guitars", name: "Guitarra", freq: 196 },
  ].map((stem) => ({
    key: stem.key,
    name: stem.name,
    fileName: `${stem.name.toLowerCase()}.wav`,
    mime: "audio/wav",
    bytes: toneWav(stem.freq),
  }));
}
