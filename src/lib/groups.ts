import { sql } from "./db";
import { newId } from "./ids";
import { normalizeEmail, validEmail, type SessionUser } from "./auth";
import { sendMail } from "./mail";

export type GroupKind = "workflow" | "band";
export type GroupRole = "admin" | "member";

function tables(kind: GroupKind) {
  return kind === "workflow"
    ? { group: "workflows", member: "workflow_members", fk: "workflow_id" }
    : { group: "bands", member: "band_members", fk: "band_id" };
}

export function parseKind(value: string): GroupKind | null {
  return value === "workflow" || value === "band" ? value : null;
}

export async function membership(kind: GroupKind, groupId: string, userId: string) {
  const table = tables(kind);
  const rows = await sql<{ role: GroupRole }>(
    `select role from ${table.member} where ${table.fk} = $1 and user_id = $2`,
    [groupId, userId],
  );
  return rows[0] ?? null;
}

export async function adminCount(kind: GroupKind, groupId: string): Promise<number> {
  const table = tables(kind);
  const rows = await sql<{ n: number }>(
    `select count(*) as n from ${table.member} where ${table.fk} = $1 and role = 'admin'`,
    [groupId],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function createGroup(kind: GroupKind, name: string, user: SessionUser): Promise<{ id: string } | { error: string; status: number }> {
  const clean = name.trim();
  if (clean.length < 1 || clean.length > 80) return { error: "Ponle nombre.", status: 400 };
  if (kind === "workflow") {
    const existing = await sql("select workflow_id from workflow_members where user_id = $1", [user.id]);
    if (existing.length > 0) return { error: "Ya perteneces a un workflow.", status: 409 };
  }
  const id = newId(kind === "workflow" ? "wf" : "band");
  const table = tables(kind);
  await sql(`insert into ${table.group} (id, name, created_by) values ($1, $2, $3)`, [id, clean, user.id]);
  await sql(`insert into ${table.member} (${table.fk}, user_id, role) values ($1, $2, 'admin')`, [id, user.id]);
  return { id };
}

export async function setRole(
  kind: GroupKind,
  groupId: string,
  userId: string,
  role: GroupRole,
): Promise<{ error: string; status: number } | { ok: true }> {
  const current = await membership(kind, groupId, userId);
  if (!current) return { error: "Esa persona no está en el grupo.", status: 404 };
  if (current.role === "admin" && role !== "admin" && (await adminCount(kind, groupId)) <= 1) {
    return { error: "Tiene que quedar al menos un admin.", status: 409 };
  }
  const table = tables(kind);
  await sql(`update ${table.member} set role = $3 where ${table.fk} = $1 and user_id = $2`, [groupId, userId, role]);
  return { ok: true };
}

export async function removeMember(
  kind: GroupKind,
  groupId: string,
  userId: string,
): Promise<{ error: string; status: number } | { ok: true }> {
  const current = await membership(kind, groupId, userId);
  if (!current) return { error: "Esa persona no está en el grupo.", status: 404 };
  if (current.role === "admin" && (await adminCount(kind, groupId)) <= 1) {
    return { error: "Tiene que quedar al menos un admin.", status: 409 };
  }
  const table = tables(kind);
  await sql(`delete from ${table.member} where ${table.fk} = $1 and user_id = $2`, [groupId, userId]);
  return { ok: true };
}

export async function inviteMember(
  kind: GroupKind,
  groupId: string,
  emailRaw: string,
  actor: SessionUser,
): Promise<{ error: string; status: number } | { ok: true }> {
  const email = normalizeEmail(emailRaw);
  if (!validEmail(email)) return { error: "Escribe un correo válido.", status: 400 };
  const table = tables(kind);
  const group = await sql<{ name: string }>(`select name from ${table.group} where id = $1`, [groupId]);
  if (!group[0]) return { error: "No está ese grupo.", status: 404 };
  const existingUser = await sql<{ id: string; status: string }>("select id, status from users where email = $1", [email]);
  if (existingUser[0]) {
    const already = await membership(kind, groupId, existingUser[0].id);
    if (already) return { error: "Esa persona ya está en el grupo.", status: 409 };
    if (kind === "workflow") {
      const other = await sql("select workflow_id from workflow_members where user_id = $1", [existingUser[0].id]);
      if (other.length > 0) return { error: "Esa persona ya pertenece a otro workflow.", status: 409 };
    }
  }
  const pending = await sql(
    "select id from invites where kind = $1 and group_id = $2 and email = $3 and status = 'pending'",
    [kind, groupId, email],
  );
  if (pending.length > 0) return { error: "Ya hay una invitación pendiente.", status: 409 };
  await sql(
    "insert into invites (id, kind, group_id, email, invited_by, status) values ($1, $2, $3, $4, $5, 'pending')",
    [newId("inv"), kind, groupId, email, actor.id],
  );
  const label = kind === "workflow" ? "workflow" : "banda";
  await sendMail(
    email,
    `Invitación a ${group[0].name}`,
    `Hola,\n\n${actor.name} te invitó al ${label} ${group[0].name} en Mixolidia.\n\nEntra en https://mixolidia.cl/entrar y acepta la invitación desde Grupos.\n\nSi todavía no tienes cuenta, créala en https://mixolidia.cl/crear-cuenta. El superadmin tiene que aprobarla antes de entrar.\n`,
  );
  return { ok: true };
}

export async function acceptInvite(inviteId: string, user: SessionUser): Promise<{ error: string; status: number } | { ok: true }> {
  const rows = await sql<{ id: string; kind: GroupKind; group_id: string; email: string; status: string }>(
    "select id, kind, group_id, email, status from invites where id = $1",
    [inviteId],
  );
  const invite = rows[0];
  if (!invite || invite.status !== "pending") return { error: "Esa invitación ya no está disponible.", status: 404 };
  if (normalizeEmail(invite.email) !== normalizeEmail(user.email)) {
    return { error: "Esa invitación es para otro correo.", status: 403 };
  }
  const kind = parseKind(invite.kind);
  if (!kind) return { error: "Esa invitación no es válida.", status: 400 };
  if (kind === "workflow") {
    const other = await sql("select workflow_id from workflow_members where user_id = $1", [user.id]);
    if (other.length > 0) return { error: "Ya perteneces a un workflow.", status: 409 };
  }
  const table = tables(kind);
  const already = await membership(kind, invite.group_id, user.id);
  if (!already) {
    const members = await sql<{ n: number }>(
      `select count(*) as n from ${table.member} where ${table.fk} = $1`,
      [invite.group_id],
    );
    const role: GroupRole = Number(members[0]?.n ?? 0) === 0 ? "admin" : "member";
    await sql(`insert into ${table.member} (${table.fk}, user_id, role) values ($1, $2, $3)`, [
      invite.group_id,
      user.id,
      role,
    ]);
  }
  await sql("update invites set status = 'accepted' where id = $1", [invite.id]);
  return { ok: true };
}
