import { currentSpace, requireActiveUser, type SessionUser, type Space } from "./auth";
import { ready } from "./db";

export async function guard(request: Request): Promise<{ user: SessionUser; space: Space } | Response> {
  await ready();
  const user = await requireActiveUser(request);
  if (user instanceof Response) return user;
  const space = await currentSpace(request, user);
  return { user, space };
}
