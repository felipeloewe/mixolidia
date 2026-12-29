import { ready } from "@/lib/db";
import { canUseSetlist, currentSpace, currentUser, listSpaces, personalSpace } from "@/lib/auth";
import { appOf, requestHost } from "@/lib/hosts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ready();
  const user = await currentUser(request);
  if (!user) return Response.json({ error: "Entra a tu cuenta." }, { status: 401 });
  const app = appOf(requestHost(request));
  if (user.status !== "active") return Response.json({ user, spaces: [], space: null, app });
  const spaces = (await listSpaces(user)).filter((space) => app !== "setlist" || space.kind !== "band");
  let space = await currentSpace(request, user);
  if (app === "setlist" && space.kind === "band") space = personalSpace(user);
  return Response.json({
    user: { ...user, setlist_access: canUseSetlist(user) },
    spaces,
    space,
    app,
    setlistAllowed: canUseSetlist(user),
  });
}
