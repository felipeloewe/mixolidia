const SPOTIFY_KINDS = new Set(["track", "album", "playlist", "episode"]);
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

export function normalizeSpotifyUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const uri = trimmed.match(/^spotify:(track|album|playlist|episode):([A-Za-z0-9]+)$/);
  if (uri) return `https://open.spotify.com/${uri[1]}/${uri[2]}`;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.hostname !== "open.spotify.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    const kindIndex = parts.findIndex((part) => SPOTIFY_KINDS.has(part));
    const id = kindIndex >= 0 ? parts[kindIndex + 1] : "";
    if (!id || !/^[A-Za-z0-9]+$/.test(id)) return null;
    return `https://open.spotify.com/${parts[kindIndex]}/${id}`;
  } catch {
    return null;
  }
}

export function spotifyEmbedUrl(value: string): string | null {
  const normalized = normalizeSpotifyUrl(value);
  if (!normalized) return null;
  return normalized.replace("https://open.spotify.com/", "https://open.spotify.com/embed/");
}

export function normalizeYoutubeUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || !YOUTUBE_HOSTS.has(parsed.hostname)) return null;
    const host = parsed.hostname.replace(/^www\./, "");
    let id = "";
    if (host === "youtu.be") {
      id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (parsed.pathname.startsWith("/embed/") || parsed.pathname.startsWith("/shorts/")) {
      id = parsed.pathname.split("/").filter(Boolean)[1] ?? "";
    } else {
      id = parsed.searchParams.get("v") ?? "";
    }
    if (!/^[\w-]{11}$/.test(id)) return null;
    return `https://www.youtube.com/watch?v=${id}`;
  } catch {
    return null;
  }
}

export function youtubeEmbedUrl(value: string): string | null {
  const normalized = normalizeYoutubeUrl(value);
  if (!normalized) return null;
  const id = new URL(normalized).searchParams.get("v");
  return id ? `https://www.youtube.com/embed/${id}` : null;
}
