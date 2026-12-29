import { guard } from "@/lib/guard";
import { sql } from "@/lib/db";
import {
  inviteMember,
  membership,
  parseKind,
  removeMember,
  setRole,
  type GroupRole,
} from "@/lib/groups";

export const dynamic = "force-dynamic";

async function load(kindValue: string, id: string, userId: string, superadmin: boolean) {
  const kind = parseKind(kindValue);
  if (!kind) return null;
  const table = kind === "workflow" ? "workflows" : "bands";
  const member = kind === "workflow" ? "workflow_members" : "band_members";
  const fk = kind === "workflow" ? "workflow_id" : "band_id";
  const groups = await sql<{ id: string; name: string }>(`select id, name from ${table} where id = $1`, [id]);
  if (!groups[0]) return null;
  const mine = await membership(kind, id, userId);
  if (!mine && !superadmin) return null;
  const members = await sql(
    `select u.id, u.name, u.email, m.role
       from ${member} m
       join users u on u.id = m.user_id
      where m.${fk} = $1
      order by m.role asc, u.name asc`,
    [id],
  );
  const invites = await sql(
    "select id, email, status from invites where kind = $1 and group_id = $2 and status = 'pending' order by created_at desc",
    [kind, id],
  );
  return { kind, group: groups[0], role: mine?.role ?? "admin", members, invites };
}

export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { kind, id } = await context.params;
  if (auth.app === "setlist" && kind === "band") return Response.json({ error: "Setlist no usa bandas." }, { status: 404 });
  const detail = await load(kind, id, auth.user.id, auth.user.is_superadmin);
  if (!detail) return Response.json({ error: "No está ese grupo." }, { status: 404 });
  return Response.json(detail);
}

export async function POST(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { kind: kindValue, id } = await context.params;
  const kind = parseKind(kindValue);
  if (!kind) return Response.json({ error: "No está ese grupo." }, { status: 404 });
  if (auth.app === "setlist" && kind === "band") return Response.json({ error: "Setlist no usa bandas." }, { status: 404 });
  const mine = await membership(kind, id, auth.user.id);
  const canAdmin = auth.user.is_superadmin || mine?.role === "admin";
  if (!canAdmin) return Response.json({ error: "Solo un admin puede hacer esto." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as
    | { email?: string; userId?: string; role?: GroupRole; remove?: boolean }
    | null;

  if (body?.email) {
    const invited = await inviteMember(kind, id, body.email, auth.user);
    if ("error" in invited) return Response.json({ error: invited.error }, { status: invited.status });
    return Response.json({ ok: true });
  }

  if (body?.userId && body.remove) {
    const removed = await removeMember(kind, id, body.userId);
    if ("error" in removed) return Response.json({ error: removed.error }, { status: removed.status });
    return Response.json({ ok: true });
  }

  if (body?.userId && (body.role === "admin" || body.role === "member")) {
    const changed = await setRole(kind, id, body.userId, body.role);
    if ("error" in changed) return Response.json({ error: changed.error }, { status: changed.status });
    return Response.json({ ok: true });
  }

  return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
}
