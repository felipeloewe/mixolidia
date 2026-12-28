import { personalSpace } from "@/lib/auth";
import { guard } from "@/lib/guard";
import { readApiKeys, saveApiKeys } from "@/lib/api-keys-route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  return readApiKeys(request, personalSpace(auth.user));
}

export async function PUT(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  return saveApiKeys(request, personalSpace(auth.user));
}
