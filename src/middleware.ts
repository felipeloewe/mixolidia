import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAppPath, isAuthPath, siteKind } from "@/lib/hosts";

export function middleware(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const kind = siteKind(host);
  const { pathname } = request.nextUrl;
  const signedIn = Boolean(request.cookies.get("mixo_session")?.value);

  if (kind === "home" && (isAppPath(pathname) || pathname.startsWith("/api/"))) {
    if (pathname.startsWith("/api/")) return NextResponse.next();
    const target = new URL(pathname + request.nextUrl.search, "https://playlist.mixolidia.cl");
    return NextResponse.redirect(target);
  }

  if (kind === "playlist" && (pathname === "/" || isAuthPath(pathname))) {
    if (!signedIn && pathname === "/") {
      return NextResponse.redirect(new URL("/entrar", "https://mixolidia.cl"));
    }
    if (isAuthPath(pathname)) {
      return NextResponse.redirect(new URL(pathname + request.nextUrl.search, "https://mixolidia.cl"));
    }
  }

  if (kind === "playlist" && isAppPath(pathname) && !signedIn) {
    return NextResponse.redirect(new URL("/entrar", "https://mixolidia.cl"));
  }

  if (kind === "local" && (pathname === "/biblioteca" || isAppPath(pathname)) && !signedIn) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|manifest.webmanifest|sw.js).*)"],
};
