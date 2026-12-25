import { ready } from "@/lib/db";
import { currentSpace, currentUser, listSpaces } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const user = await currentUser(request);
  if (!user) return Response.json({ error: "Entra a tu cuenta." }, { status: 401 });
  if (user.status !== "active") return Response.json({ user, spaces: [], space: null });
  const spaces = await listSpaces(user);
  const space = await currentSpace(request, user);
  return Response.json({ user, spaces, space });
}
