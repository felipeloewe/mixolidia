import { listVersions } from "@/lib/queries";
import { guard } from "@/lib/guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const versions = await listVersions(auth.space, auth.app);
  return Response.json({ versions });
}
