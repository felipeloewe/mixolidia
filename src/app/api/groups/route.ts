import { guard } from "@/lib/guard";
import { sql } from "@/lib/db";
import { createGroup, parseKind } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const workflows = await sql(
    `select w.id, w.name, m.role
       from workflow_members m
       join workflows w on w.id = m.workflow_id
      where m.user_id = $1
      order by w.name asc`,
    [auth.user.id],
  );
  const bands = auth.app === "setlist"
    ? []
    : await sql(
        `select b.id, b.name, m.role
           from band_members m
           join bands b on b.id = m.band_id
          where m.user_id = $1
          order by b.name asc`,
        [auth.user.id],
      );
  const invites = await sql(
    `select i.id, i.kind, i.group_id, i.email, i.status,
            case when i.kind = 'workflow' then w.name else b.name end as group_name
       from invites i
       left join workflows w on i.kind = 'workflow' and w.id = i.group_id
       left join bands b on i.kind = 'band' and b.id = i.group_id
      where i.email = $1 and i.status = 'pending'
      order by i.created_at desc`,
    [auth.user.email],
  );
  const visibleInvites = auth.app === "setlist" ? invites.filter((invite) => (invite as { kind: string }).kind === "workflow") : invites;
  return Response.json({ workflows, bands, invites: visibleInvites });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as { kind?: string; name?: string } | null;
  const kind = parseKind(body?.kind ?? "");
  if (!kind) return Response.json({ error: "Elige workflow o banda." }, { status: 400 });
  if (auth.app === "setlist" && kind === "band") {
    return Response.json({ error: "Setlist no usa bandas." }, { status: 404 });
  }
  const created = await createGroup(kind, body?.name ?? "", auth.user);
  if ("error" in created) return Response.json({ error: created.error }, { status: created.status });
  return Response.json({ id: created.id }, { status: 201 });
}
