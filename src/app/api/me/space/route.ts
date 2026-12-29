import { ready } from "@/lib/db";
import { listSpaces, requireActiveUser, spaceCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await ready();
  const user = await requireActiveUser(request);
  if (user instanceof Response) return user;
  const body = (await request.json().catch(() => null)) as { kind?: string; id?: string } | null;
  const spaces = await listSpaces(user);
  const space = spaces.find((item) => item.kind === body?.kind && item.id === body?.id);
  if (!space) return Response.json({ error: "No puedes entrar a ese espacio." }, { status: 403 });
  const response = Response.json({ space });
  response.headers.append("Set-Cookie", spaceCookie(request, space));
  return response;
}
