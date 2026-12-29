import { appOf, requestHost } from "./hosts";
import { canUseSetlist, currentSpace, personalSpace, requireActiveUser, type SessionUser, type Space } from "./auth";
import { ready } from "./db";
import type { AppId } from "./hosts";

export async function guard(request: Request): Promise<{ user: SessionUser; space: Space; app: AppId } | Response> {
  await ready();
  const user = await requireActiveUser(request);
  if (user instanceof Response) return user;
  const app = appOf(requestHost(request));
  if (app === "setlist" && !canUseSetlist(user)) {
    return Response.json({ error: "El superadmin todavía no habilitó Setlist para tu cuenta." }, { status: 403 });
  }
  let space = await currentSpace(request, user);
  if (app === "setlist" && space.kind === "band") space = personalSpace(user);
  return { user, space, app };
}
