import { sql } from "./db";
import { newId } from "./ids";
import { hashToken, randomToken, safeEqual } from "./password";
import { hostnameOf, requestHost, siteKind } from "./hosts";

export type UserStatus = "pending" | "active" | "rejected";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  is_superadmin: boolean;
  setlist_access: boolean;
};

export type Space = { kind: "user" | "workflow" | "band"; id: string; name: string };

const SESSION_COOKIE = "mixo_session";
const SPACE_COOKIE = "mixo_space";
const SESSION_DAYS = 30;

const rate = globalThis as unknown as { mixoRate?: Map<string, number[]> };

function hits(): Map<string, number[]> {
  rate.mixoRate ??= new Map();
  return rate.mixoRate;
}

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits().get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= max) {
    hits().set(key, recent);
    return false;
  }
  recent.push(now);
  hits().set(key, recent);
  return true;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 190;
}

export function readCookie(request: Request, name: string): string {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function cookieBits(request: Request, name: string, value: string, maxAge: number): string {
  const host = requestHost(request);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (siteKind(host) !== "local" && !hostnameOf(host).endsWith(".localhost")) {
    parts.push("Secure", "Domain=.mixolidia.cl");
  }
  return parts.join("; ");
}

export function sessionCookie(request: Request, token: string): string {
  return cookieBits(request, SESSION_COOKIE, token, SESSION_DAYS * 24 * 60 * 60);
}

export function clearSessionCookie(request: Request): string {
  return cookieBits(request, SESSION_COOKIE, "", 0);
}

export function spaceCookie(request: Request, space: Space): string {
  return cookieBits(request, SPACE_COOKIE, `${space.kind}:${space.id}`, SESSION_DAYS * 24 * 60 * 60);
}

export function clearSpaceCookie(request: Request): string {
  return cookieBits(request, SPACE_COOKIE, "", 0);
}

export async function createSession(userId: string): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    "insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, $4)",
    [newId("ses"), userId, hashToken(token), expires.toISOString().slice(0, 19).replace("T", " ")],
  );
  return token;
}

export async function destroySession(request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

function asBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

export async function currentUser(request: Request): Promise<SessionUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const rows = await sql<SessionUser & { expires_at: string | Date }>(
    `select u.id, u.email, u.name, u.status, u.is_superadmin, u.setlist_access, s.expires_at
       from sessions s
       join users u on u.id = s.user_id
      where s.token_hash = $1`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    status: row.status,
    is_superadmin: asBool(row.is_superadmin),
    setlist_access: asBool(row.is_superadmin) || asBool((row as SessionUser & { setlist_access?: unknown }).setlist_access),
  };
}

export function canUseSetlist(user: SessionUser): boolean {
  return user.is_superadmin || user.setlist_access;
}

export async function requireActiveUser(request: Request): Promise<SessionUser | Response> {
  const user = await currentUser(request);
  if (!user) return Response.json({ error: "Entra a tu cuenta." }, { status: 401 });
  if (user.status !== "active") {
    return Response.json({ error: "Tu cuenta todavía no está activa." }, { status: 403 });
  }
  return user;
}

export async function requireSuperadmin(request: Request): Promise<SessionUser | Response> {
  const user = await requireActiveUser(request);
  if (user instanceof Response) return user;
  if (!user.is_superadmin) return Response.json({ error: "Solo el superadmin puede hacer esto." }, { status: 403 });
  return user;
}

export function personalSpace(user: SessionUser): Space {
  return { kind: "user", id: user.id, name: "Personal" };
}

export async function listSpaces(user: SessionUser): Promise<Space[]> {
  const spaces = [personalSpace(user)];
  const workflows = await sql<{ id: string; name: string }>(
    `select w.id, w.name
       from workflow_members m
       join workflows w on w.id = m.workflow_id
      where m.user_id = $1
      order by w.name asc`,
    [user.id],
  );
  const bands = await sql<{ id: string; name: string }>(
    `select b.id, b.name
       from band_members m
       join bands b on b.id = m.band_id
      where m.user_id = $1
      order by b.name asc`,
    [user.id],
  );
  for (const workflow of workflows) spaces.push({ kind: "workflow", id: workflow.id, name: workflow.name });
  for (const band of bands) spaces.push({ kind: "band", id: band.id, name: band.name });
  return spaces;
}

export async function currentSpace(request: Request, user: SessionUser): Promise<Space> {
  const spaces = await listSpaces(user);
  const raw = readCookie(request, SPACE_COOKIE);
  const [kind, id] = raw.split(":");
  return spaces.find((space) => space.kind === kind && space.id === id) ?? spaces[0];
}

export function bootstrapMatches(code: string): boolean {
  const expected = process.env.SUPERADMIN_BOOTSTRAP?.trim() ?? "";
  if (!expected || !code) return false;
  return safeEqual(code.trim(), expected);
}

export function clientKey(request: Request, action: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return `${action}:${forwarded || hostnameOf(requestHost(request)) || "local"}`;
}
