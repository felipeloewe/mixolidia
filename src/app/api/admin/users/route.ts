import { ready, sql } from "@/lib/db";
import { requireSuperadmin } from "@/lib/auth";
import { sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const admin = await requireSuperadmin(request);
  if (admin instanceof Response) return admin;
  const users = await sql(
    `select id, name, email, status, is_superadmin, setlist_access, created_at
       from users
      order by case status when 'pending' then 0 when 'active' then 1 else 2 end, created_at desc`,
  );
  return Response.json({ users });
}

export async function POST(request: Request) {
  await ready();
  const admin = await requireSuperadmin(request);
  if (admin instanceof Response) return admin;
  const body = (await request.json().catch(() => null)) as
    | { userId?: string; action?: "approve" | "reject"; superadmin?: boolean; setlistAccess?: boolean }
    | null;
  const userId = body?.userId ?? "";
  const users = await sql<{ id: string; email: string; name: string; status: string; is_superadmin: boolean | number }>(
    "select id, email, name, status, is_superadmin from users where id = $1",
    [userId],
  );
  const user = users[0];
  if (!user) return Response.json({ error: "No está esa cuenta." }, { status: 404 });

  if (body?.action === "approve") {
    await sql("update users set status = 'active' where id = $1", [user.id]);
    await sendMail(
      user.email,
      "Tu cuenta de Mixolidia ya está activa",
      `Hola ${user.name},\n\nEl superadmin aprobó tu cuenta. Ya puedes entrar en https://mixolidia.cl/entrar\n`,
    );
    return Response.json({ ok: true });
  }
  if (body?.action === "reject") {
    if (user.id === admin.id) return Response.json({ error: "No puedes rechazar tu propia cuenta." }, { status: 409 });
    await sql("update users set status = 'rejected' where id = $1", [user.id]);
    await sql("delete from sessions where user_id = $1", [user.id]);
    return Response.json({ ok: true });
  }
  if (typeof body?.setlistAccess === "boolean") {
    await sql("update users set setlist_access = $2 where id = $1", [user.id, body.setlistAccess]);
    return Response.json({ ok: true });
  }
  if (typeof body?.superadmin === "boolean") {
    if (!body.superadmin) {
      const others = await sql<{ n: number }>(
        "select count(*) as n from users where is_superadmin = true and status = 'active' and id <> $1",
        [user.id],
      );
      if (Number(others[0]?.n ?? 0) < 1) {
        return Response.json({ error: "Tiene que quedar al menos un superadmin." }, { status: 409 });
      }
    }
    await sql("update users set is_superadmin = $2 where id = $1", [user.id, body.superadmin]);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
}
