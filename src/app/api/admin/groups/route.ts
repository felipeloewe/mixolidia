import { ready, sql } from "@/lib/db";
import { requireSuperadmin } from "@/lib/auth";
import { parseKind, setRole, type GroupRole } from "@/lib/groups";
import { appOf, requestHost } from "@/lib/hosts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const admin = await requireSuperadmin(request);
  if (admin instanceof Response) return admin;
  const workflows = await sql(
    `select w.id, w.name, m.user_id, m.role, u.name as user_name, u.email
       from workflows w
       join workflow_members m on m.workflow_id = w.id
       join users u on u.id = m.user_id
      order by w.name asc, m.role asc, u.name asc`,
  );
  const bands = appOf(requestHost(request)) === "setlist"
    ? []
    : await sql(
        `select b.id, b.name, m.user_id, m.role, u.name as user_name, u.email
           from bands b
           join band_members m on m.band_id = b.id
           join users u on u.id = m.user_id
          order by b.name asc, m.role asc, u.name asc`,
      );
  return Response.json({ workflows, bands });
}

export async function POST(request: Request) {
  await ready();
  const admin = await requireSuperadmin(request);
  if (admin instanceof Response) return admin;
  const body = (await request.json().catch(() => null)) as
    | { kind?: string; groupId?: string; userId?: string; role?: GroupRole }
    | null;
  const kind = parseKind(body?.kind ?? "");
  if (!kind || !body?.groupId || !body.userId || (body.role !== "admin" && body.role !== "member")) {
    return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
  }
  const changed = await setRole(kind, body.groupId, body.userId, body.role);
  if ("error" in changed) return Response.json({ error: changed.error }, { status: changed.status });
  return Response.json({ ok: true });
}
