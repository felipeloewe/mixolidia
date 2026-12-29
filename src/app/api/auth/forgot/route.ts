import { ready, sql } from "@/lib/db";
import { clientKey, normalizeEmail, rateLimit, validEmail } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { hashToken, randomToken } from "@/lib/password";
import { sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  if (!rateLimit(clientKey(request, "forgot"), 6, 15 * 60 * 1000)) {
    return Response.json({ error: "Espera un momento antes de volver a intentarlo." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = normalizeEmail(body?.email ?? "");
  const generic = { ok: true, message: "Si la cuenta existe, enviamos un enlace para cambiar la clave." };
  if (!validEmail(email)) return Response.json(generic);
  const users = await sql<{ id: string; name: string; status: string }>(
    "select id, name, status from users where email = $1",
    [email],
  );
  const user = users[0];
  if (!user || user.status === "rejected") return Response.json(generic);
  const token = randomToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 19).replace("T", " ");
  await sql(
    "insert into auth_tokens (id, user_id, purpose, token_hash, expires_at) values ($1, $2, 'reset', $3, $4)",
    [newId("tok"), user.id, hashToken(token), expires],
  );
  const sent = await sendMail(
    email,
    "Cambia tu clave de Mixolidia",
    `Hola ${user.name},\n\nPara elegir una clave nueva, abre este enlace. Vence en una hora.\n\nhttps://mixolidia.cl/restablecer?token=${token}\n\nSi no lo pediste, ignora este correo.\n`,
  );
  if (!sent.ok) return Response.json({ error: sent.error }, { status: 502 });
  return Response.json(generic);
}
