import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { hostnameOf, isAppPath, isAuthPath, isSetlistHiddenPath, siteKind } from "@/lib/hosts";

export function middleware(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const kind = siteKind(host);
  const localName = hostnameOf(host).endsWith(".localhost") || hostnameOf(host) === "localhost" || hostnameOf(host) === "127.0.0.1";
  const { pathname } = request.nextUrl;
  const signedIn = Boolean(request.cookies.get("mixo_session")?.value);
  const login = localName ? new URL("/entrar", request.url) : new URL("/entrar", "https://mixolidia.cl");

  if (kind === "home" && (isAppPath(pathname) || pathname.startsWith("/api/"))) {
    if (pathname.startsWith("/api/")) return NextResponse.next();
    const target = new URL(pathname + request.nextUrl.search, "https://playlist.mixolidia.cl");
    return NextResponse.redirect(target);
  }

  if ((kind === "playlist" || kind === "setlist" || kind === "karaoke") && (pathname === "/" || isAuthPath(pathname))) {
    if (!signedIn && pathname === "/") {
      return NextResponse.redirect(login);
    }
    if (isAuthPath(pathname) && !localName) {
      return NextResponse.redirect(new URL(pathname + request.nextUrl.search, "https://mixolidia.cl"));
    }
  }

  if ((kind === "playlist" || kind === "setlist" || kind === "karaoke") && isAppPath(pathname) && !signedIn) {
    return NextResponse.redirect(login);
  }

  if (kind === "setlist" && isSetlistHiddenPath(pathname)) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (kind === "local" && (pathname === "/biblioteca" || isAppPath(pathname)) && !signedIn) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }

  if ((kind === "setlist" || kind === "karaoke") && localName && pathname === "/" && !signedIn) {
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|manifest.webmanifest|sw.js).*)"],
};
