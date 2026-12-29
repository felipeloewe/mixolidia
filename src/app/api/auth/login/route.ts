import { ready, sql } from "@/lib/db";
import {
  clientKey,
  createSession,
  normalizeEmail,
  rateLimit,
  sessionCookie,
  spaceCookie,
  validEmail,
  type SessionUser,
} from "@/lib/auth";
import { verifySecret } from "@/lib/password";
import { afterLoginPath, requestHost } from "@/lib/hosts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  if (!rateLimit(clientKey(request, "login"), 12, 15 * 60 * 1000)) {
    return Response.json({ error: "Espera un momento antes de volver a intentarlo." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = normalizeEmail(body?.email ?? "");
  const password = body?.password ?? "";
  if (!validEmail(email) || password === "") {
    return Response.json({ error: "Correo o clave incorrectos." }, { status: 400 });
  }
  const rows = await sql<SessionUser & { password_hash: string }>(
    "select id, email, name, status, is_superadmin, password_hash from users where email = $1",
    [email],
  );
  const user = rows[0];
  if (!user || !verifySecret(password, user.password_hash)) {
    return Response.json({ error: "Correo o clave incorrectos." }, { status: 401 });
  }
  if (user.status === "pending") {
    return Response.json({ error: "Tu cuenta todavía espera la aprobación del superadmin.", status: "pending" }, { status: 403 });
  }
  if (user.status !== "active") {
    return Response.json({ error: "Esta cuenta no puede entrar." }, { status: 403 });
  }
  const token = await createSession(user.id);
  const response = Response.json({ ok: true, next: afterLoginPath(requestHost(request)) });
  response.headers.append("Set-Cookie", sessionCookie(request, token));
  response.headers.append("Set-Cookie", spaceCookie(request, { kind: "user", id: user.id, name: "Personal" }));
  return response;
}
