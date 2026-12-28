import { readApiKeys, saveApiKeys } from "@/lib/api-keys-route";
import { sql } from "@/lib/db";
import { guard } from "@/lib/guard";
import { membership, parseKind } from "@/lib/groups";

export const dynamic = "force-dynamic";

async function groupSpace(request: Request, kindValue: string, id: string) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const kind = parseKind(kindValue);
  if (!kind) return Response.json({ error: "No está ese grupo." }, { status: 404 });
  if (auth.app === "setlist" && kind === "band") return Response.json({ error: "Setlist no usa bandas." }, { status: 404 });
  const table = kind === "workflow" ? "workflows" : "bands";
  const groups = await sql<{ id: string; name: string }>(`select id, name from ${table} where id = $1`, [id]);
  if (!groups[0]) return Response.json({ error: "No está ese grupo." }, { status: 404 });
  const mine = await membership(kind, id, auth.user.id);
  if (!mine && !auth.user.is_superadmin) return Response.json({ error: "No está ese grupo." }, { status: 404 });
  return { kind, id: groups[0].id, name: groups[0].name };
}

export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await context.params;
  const space = await groupSpace(request, kind, id);
  if (space instanceof Response) return space;
  return readApiKeys(request, space);
}

export async function PUT(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await context.params;
  const space = await groupSpace(request, kind, id);
  if (space instanceof Response) return space;
  return saveApiKeys(request, space);
}
