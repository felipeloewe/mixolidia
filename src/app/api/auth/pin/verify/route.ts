import { ready, sql } from "@/lib/db";
import {
  clientKey,
  createSession,
  normalizeEmail,
  rateLimit,
  sessionCookie,
  spaceCookie,
  validEmail,
} from "@/lib/auth";
import { hashToken } from "@/lib/password";
import { afterLoginPath, requestHost } from "@/lib/hosts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  if (!rateLimit(clientKey(request, "pin-verify"), 12, 15 * 60 * 1000)) {
    return Response.json({ error: "Espera un momento antes de volver a intentarlo." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { email?: string; pin?: string } | null;
  const email = normalizeEmail(body?.email ?? "");
  const pin = (body?.pin ?? "").trim();
  if (!validEmail(email) || !/^\d{6}$/.test(pin)) {
    return Response.json({ error: "El código no es válido." }, { status: 400 });
  }
  const users = await sql<{ id: string; status: string }>("select id, status from users where email = $1", [email]);
  const user = users[0];
  if (!user || user.status !== "active") return Response.json({ error: "El código no es válido." }, { status: 401 });
  const tokens = await sql<{ id: string; token_hash: string; expires_at: string | Date; attempts: number }>(
    `select id, token_hash, expires_at, attempts from auth_tokens
      where user_id = $1 and purpose = 'pin' and used_at is null
      order by created_at desc limit 1`,
    [user.id],
  );
  const token = tokens[0];
  if (!token || new Date(token.expires_at).getTime() < Date.now() || token.attempts >= 5) {
    return Response.json({ error: "El código venció o no es válido." }, { status: 401 });
  }
  if (token.token_hash !== hashToken(pin)) {
    await sql("update auth_tokens set attempts = attempts + 1 where id = $1", [token.id]);
    return Response.json({ error: "El código no es válido." }, { status: 401 });
  }
  await sql("update auth_tokens set used_at = $2 where id = $1", [
    token.id,
    new Date().toISOString().slice(0, 19).replace("T", " "),
  ]);
  const session = await createSession(user.id);
  const response = Response.json({ ok: true, next: afterLoginPath(requestHost(request)) });
  response.headers.append("Set-Cookie", sessionCookie(request, session));
  response.headers.append("Set-Cookie", spaceCookie(request, { kind: "user", id: user.id, name: "Personal" }));
  return response;
}
