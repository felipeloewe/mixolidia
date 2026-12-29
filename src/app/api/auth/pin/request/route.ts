import { ready, sql } from "@/lib/db";
import { clientKey, normalizeEmail, rateLimit, validEmail } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { hashToken, randomPin } from "@/lib/password";
import { sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  if (!rateLimit(clientKey(request, "pin"), 6, 15 * 60 * 1000)) {
    return Response.json({ error: "Espera un momento antes de pedir otro código." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = normalizeEmail(body?.email ?? "");
  const generic = { ok: true, message: "Si la cuenta está activa, enviamos un código a ese correo." };
  if (!validEmail(email)) return Response.json(generic);
  const users = await sql<{ id: string; name: string; status: string }>(
    "select id, name, status from users where email = $1",
    [email],
  );
  const user = users[0];
  if (!user || user.status !== "active") return Response.json(generic);
  const pin = randomPin();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString().slice(0, 19).replace("T", " ");
  await sql("update auth_tokens set used_at = $2 where user_id = $1 and purpose = 'pin' and used_at is null", [
    user.id,
    new Date().toISOString().slice(0, 19).replace("T", " "),
  ]);
  await sql(
    "insert into auth_tokens (id, user_id, purpose, token_hash, expires_at) values ($1, $2, 'pin', $3, $4)",
    [newId("tok"), user.id, hashToken(pin), expires],
  );
  const sent = await sendMail(
    email,
    "Tu código de acceso a Mixolidia",
    `Hola ${user.name},\n\nTu código de acceso es ${pin}. Vence en 10 minutos.\n\nSi no lo pediste, ignora este correo.\n`,
  );
  if (!sent.ok) return Response.json({ error: sent.error }, { status: 502 });
  return Response.json(generic);
}
