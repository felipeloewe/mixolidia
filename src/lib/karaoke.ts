export type SingerMode = "solista" | "grupo";
export type KaraokeMode = "pista" | "memoria";

export function isSingerMode(value: string): value is SingerMode {
  return value === "solista" || value === "grupo";
}

export function isKaraokeMode(value: string): value is KaraokeMode {
  return value === "pista" || value === "memoria";
}

export function isVocalTrack(name: string): boolean {
  const text = name.toLowerCase();
  return ["voz", "vocal", "voice", "cantante", "coro", "choir"].some((word) => text.includes(word));
}

export function lyricLines(lyrics: string): { singer: string; text: string }[] {
  return lyrics
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = /^([^:]{1,40}):\s*(.+)$/.exec(line);
      if (!match) return { singer: "", text: line };
      return { singer: match[1].trim(), text: match[2].trim() };
    });
}
