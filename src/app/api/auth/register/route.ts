import { ready, sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import {
  bootstrapMatches,
  clientKey,
  normalizeEmail,
  rateLimit,
  validEmail,
} from "@/lib/auth";
import { hashSecret } from "@/lib/password";
import { sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  if (!rateLimit(clientKey(request, "register"), 8, 15 * 60 * 1000)) {
    return Response.json({ error: "Espera un momento antes de volver a intentarlo." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as
    | { name?: string; email?: string; password?: string; bootstrapCode?: string }
    | null;
  const name = body?.name?.trim() ?? "";
  const email = normalizeEmail(body?.email ?? "");
  const password = body?.password ?? "";
  if (name.length < 2 || name.length > 120) {
    return Response.json({ error: "Escribe tu nombre." }, { status: 400 });
  }
  if (!validEmail(email)) return Response.json({ error: "Escribe un correo válido." }, { status: 400 });
  if (password.length < 8 || password.length > 120) {
    return Response.json({ error: "La clave tiene que tener al menos 8 caracteres." }, { status: 400 });
  }
  const existing = await sql("select id from users where email = $1", [email]);
  if (existing.length > 0) return Response.json({ error: "Ese correo ya tiene una cuenta." }, { status: 409 });

  const superEmail = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const bootstrap = bootstrapMatches(body?.bootstrapCode ?? "");
  const superadmin = bootstrap || (superEmail !== "" && email === superEmail);
  const id = newId("usr");
  await sql(
    "insert into users (id, email, name, password_hash, status, is_superadmin) values ($1, $2, $3, $4, $5, $6)",
    [id, email, name, hashSecret(password), superadmin ? "active" : "pending", superadmin],
  );

  if (superadmin) {
    return Response.json({ status: "active", superadmin: true }, { status: 201 });
  }

  await sendMail(
    email,
    "Recibimos tu solicitud en Mixolidia",
    `Hola ${name},\n\nTu cuenta quedó creada y está esperando la aprobación del superadmin. Te avisaremos a este correo cuando puedas entrar.\n`,
  );
  const admins = await sql<{ email: string }>("select email from users where is_superadmin = true and status = 'active'");
  for (const admin of admins) {
    await sendMail(
      admin.email,
      "Nueva solicitud de cuenta en Mixolidia",
      `${name} (${email}) pidió entrar a Mixolidia. Revísala en https://playlist.mixolidia.cl/admin\n`,
    );
  }
  return Response.json({ status: "pending" }, { status: 201 });
}
