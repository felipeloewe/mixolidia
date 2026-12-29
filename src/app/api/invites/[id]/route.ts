import { guard } from "@/lib/guard";
import { sql } from "@/lib/db";
import { acceptInvite } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as { accept?: boolean } | null;
  if (body?.accept === false) {
    const rows = await sql<{ email: string; status: string }>("select email, status from invites where id = $1", [id]);
    if (!rows[0] || rows[0].status !== "pending" || rows[0].email !== auth.user.email) {
      return Response.json({ error: "Esa invitación ya no está disponible." }, { status: 404 });
    }
    await sql("update invites set status = 'declined' where id = $1", [id]);
    return Response.json({ ok: true });
  }
  const accepted = await acceptInvite(id, auth.user);
  if ("error" in accepted) return Response.json({ error: accepted.error }, { status: accepted.status });
  return Response.json({ ok: true });
}
