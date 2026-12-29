export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

const ALLOWED = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/ogg",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
  "audio/flac",
  "audio/x-flac",
  "audio/x-m4a",
]);

export function normalizeMime(type: string, fileName: string): string | null {
  const lower = type.toLowerCase().split(";")[0]?.trim() ?? "";
  if (ALLOWED.has(lower)) return lower === "audio/mp3" ? "audio/mpeg" : lower;
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const byExt: Record<string, string> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    webm: "audio/webm",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
  };
  return byExt[ext] ?? null;
}

export function safeFileName(name: string): string {
  const base = name.replaceAll("\\", "/").split("/").pop() ?? "audio";
  return base.replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, "_").slice(0, 120) || "audio";
}
