export type SiteKind = "home" | "playlist" | "setlist" | "karaoke" | "local";
export type AppId = "playlist" | "setlist";

export function hostnameOf(host: string): string {
  return host.split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

export function siteKind(host: string): SiteKind {
  const name = hostnameOf(host);
  if (name === "mixolidia.cl" || name === "www.mixolidia.cl") return "home";
  if (name === "playlist.mixolidia.cl" || name === "playlist.localhost") return "playlist";
  if (name === "setlist.mixolidia.cl" || name === "www.setlist.mixolidia.cl" || name === "setlist.localhost") return "setlist";
  if (name === "karaoke.mixolidia.cl" || name === "www.karaoke.mixolidia.cl" || name === "karaoke.localhost") return "karaoke";
  return "local";
}

export function appOf(host: string): AppId {
  return siteKind(host) === "setlist" ? "setlist" : "playlist";
}

export function isKaraokeHost(host: string): boolean {
  return siteKind(host) === "karaoke";
}

export function requestHost(request: Request): string {
  return request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
}

export function homeOrigin(host: string): string {
  return siteKind(host) === "local" || hostnameOf(host).endsWith(".localhost") ? "" : "https://mixolidia.cl";
}

function localOrigin(host: string, name: string): string {
  const port = host.split(":")[1] || "3000";
  return `http://${name}:${port}`;
}

export function playlistOrigin(host: string): string {
  const kind = siteKind(host);
  if (kind === "local") return "";
  if (hostnameOf(host).endsWith(".localhost")) return localOrigin(host, "playlist.localhost");
  return "https://playlist.mixolidia.cl";
}

export function setlistOrigin(host: string): string {
  const kind = siteKind(host);
  if (kind === "local" || hostnameOf(host).endsWith(".localhost")) return localOrigin(host, "setlist.localhost");
  return "https://setlist.mixolidia.cl";
}

export function karaokeOrigin(host: string): string {
  const kind = siteKind(host);
  if (kind === "local" || hostnameOf(host).endsWith(".localhost")) return localOrigin(host, "karaoke.localhost");
  return "https://karaoke.mixolidia.cl";
}

export function afterLoginPath(host: string): string {
  if (siteKind(host) === "setlist") {
    return hostnameOf(host).endsWith(".localhost") ? "/" : `${setlistOrigin(host)}/`;
  }
  if (siteKind(host) === "karaoke") {
    return hostnameOf(host).endsWith(".localhost") ? "/" : `${karaokeOrigin(host)}/`;
  }
  return siteKind(host) === "local" ? "/biblioteca" : `${playlistOrigin(host) || ""}/`;
}

export function loginPath(host: string): string {
  const kind = siteKind(host);
  if (kind === "local" || hostnameOf(host).endsWith(".localhost")) return "/entrar";
  return "https://mixolidia.cl/entrar";
}

export const APP_PREFIXES = [
  "/biblioteca",
  "/artistas",
  "/estilos",
  "/playlists",
  "/playlist",
  "/setlists",
  "/setlist",
  "/cancion",
  "/karaoke",
  "/grupos",
  "/admin",
  "/registro",
];

export const AUTH_PREFIXES = ["/crear-cuenta", "/entrar", "/olvide-clave", "/restablecer", "/pendiente"];

export function isAppPath(pathname: string): boolean {
  return APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isAuthPath(pathname: string): boolean {
  return AUTH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isSetlistHiddenPath(pathname: string): boolean {
  return (
    pathname === "/artistas" ||
    pathname.startsWith("/artistas/") ||
    pathname === "/estilos" ||
    pathname.startsWith("/estilos/") ||
    pathname.startsWith("/grupos/band")
  );
}
