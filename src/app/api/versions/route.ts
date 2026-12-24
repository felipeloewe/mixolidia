import { ready } from "@/lib/db";
import { listVersions } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  await ready();
  const versions = await listVersions();
  return Response.json({ versions });
}
