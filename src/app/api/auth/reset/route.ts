import { ready, sql } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/auth";
import { hashSecret, hashToken } from "@/lib/password";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  if (!rateLimit(clientKey(request, "reset"), 8, 15 * 60 * 1000)) {
    return Response.json({ error: "Espera un momento antes de volver a intentarlo." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { token?: string; password?: string } | null;
  const token = body?.token?.trim() ?? "";
  const password = body?.password ?? "";
  if (token.length < 20) return Response.json({ error: "El enlace no es válido." }, { status: 400 });
  if (password.length < 8 || password.length > 120) {
    return Response.json({ error: "La clave tiene que tener al menos 8 caracteres." }, { status: 400 });
  }
  const rows = await sql<{ id: string; user_id: string; expires_at: string | Date; used_at: string | null }>(
    "select id, user_id, expires_at, used_at from auth_tokens where purpose = 'reset' and token_hash = $1",
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return Response.json({ error: "El enlace venció o no es válido." }, { status: 400 });
  }
  await sql("update users set password_hash = $2 where id = $1", [row.user_id, hashSecret(password)]);
  await sql("update auth_tokens set used_at = $2 where id = $1", [
    row.id,
    new Date().toISOString().slice(0, 19).replace("T", " "),
  ]);
  await sql("delete from sessions where user_id = $1", [row.user_id]);
  return Response.json({ ok: true });
}
