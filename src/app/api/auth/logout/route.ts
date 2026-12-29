import { ready } from "@/lib/db";
import { clearSessionCookie, clearSpaceCookie, destroySession } from "@/lib/auth";
import { homeOrigin, requestHost } from "@/lib/hosts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  await destroySession(request);
  const host = requestHost(request);
  const response = Response.json({ ok: true, next: homeOrigin(host) || "/" });
  response.headers.append("Set-Cookie", clearSessionCookie(request));
  response.headers.append("Set-Cookie", clearSpaceCookie(request));
  return response;
}
