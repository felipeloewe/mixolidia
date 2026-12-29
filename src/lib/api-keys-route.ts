import { guard } from "./guard";
import { canEditSpaceKeys, canViewSpaceKeys, cleanApiKey, spaceKeyStatus, writeSpaceKeys } from "./space-keys";
import type { Space } from "./auth";

type Body = {
  musicAiKey?: string;
  aiodeKey?: string;
  clearMusicAi?: boolean;
  clearAiode?: boolean;
};

export async function readApiKeys(request: Request, space: Space) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (!(await canViewSpaceKeys(auth.user, space))) {
    return Response.json({ error: "No puedes ver las conexiones de ese espacio." }, { status: 403 });
  }
  return Response.json({
    space: { kind: space.kind, id: space.id, name: space.name },
    canEdit: await canEditSpaceKeys(auth.user, space),
    ...(await spaceKeyStatus(space)),
  });
}

export async function saveApiKeys(request: Request, space: Space) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  if (!(await canEditSpaceKeys(auth.user, space))) {
    return Response.json({ error: "Solo un admin puede cargar las conexiones de este espacio." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body) return Response.json({ error: "No se entendió el cambio." }, { status: 400 });

  const patch: { musicAi?: string | null; aiode?: string | null } = {};
  if (body.clearMusicAi) patch.musicAi = null;
  else if (typeof body.musicAiKey === "string" && body.musicAiKey.trim() !== "") {
    const key = cleanApiKey(body.musicAiKey);
    if (!key) return Response.json({ error: "La clave de Music AI no es válida." }, { status: 400 });
    patch.musicAi = key;
  }
  if (body.clearAiode) patch.aiode = null;
  else if (typeof body.aiodeKey === "string" && body.aiodeKey.trim() !== "") {
    const key = cleanApiKey(body.aiodeKey);
    if (!key) return Response.json({ error: "La clave de Aiode no es válida." }, { status: 400 });
    patch.aiode = key;
  }
  if (patch.musicAi === undefined && patch.aiode === undefined) {
    return Response.json({ error: "Escribe una clave o quita la conexión." }, { status: 400 });
  }

  await writeSpaceKeys(space, patch, auth.user.id);
  return Response.json({
    space: { kind: space.kind, id: space.id, name: space.name },
    canEdit: true,
    ...(await spaceKeyStatus(space)),
  });
}
