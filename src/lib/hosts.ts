export type SiteKind = "home" | "playlist" | "local";

export function hostnameOf(host: string): string {
  return host.split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

export function siteKind(host: string): SiteKind {
  const name = hostnameOf(host);
  if (name === "mixolidia.cl" || name === "www.mixolidia.cl") return "home";
  if (name === "playlist.mixolidia.cl") return "playlist";
  return "local";
}

export function requestHost(request: Request): string {
  return request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
}

export function homeOrigin(host: string): string {
  return siteKind(host) === "local" ? "" : "https://mixolidia.cl";
}

export function playlistOrigin(host: string): string {
  return siteKind(host) === "local" ? "" : "https://playlist.mixolidia.cl";
}

export function afterLoginPath(host: string): string {
  return siteKind(host) === "local" ? "/biblioteca" : `${playlistOrigin(host)}/`;
}

export function loginPath(host: string): string {
  return siteKind(host) === "local" ? "/entrar" : `${homeOrigin(host)}/entrar`;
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
