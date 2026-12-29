import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import type { SessionUser, Space } from "./auth";
import { sql } from "./db";
import { membership } from "./groups";

const PREFIX = "v1";

type KeyRow = {
  music_ai_key: string;
  aiode_key: string;
};

export type SpaceKeyStatus = {
  musicAi: { configured: boolean; hint: string };
  aiode: { configured: boolean; hint: string };
};

function keyMaterial(): Buffer {
  const explicit = process.env.API_KEY_SECRET?.trim() ?? "";
  const mysqlPassword = process.env.MYSQL_PASSWORD ?? "";
  const mysqlDatabase = process.env.MYSQL_DATABASE?.trim() ?? "";
  const source = explicit || (mysqlPassword && mysqlDatabase ? `mysql:${mysqlDatabase}:${mysqlPassword}` : "mixolidia-local-api-keys");
  return scryptSync(source, "mixolidia-space-api", 32);
}

export function encryptSecret(plain: string): string {
  if (!plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyMaterial(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return "";
  const [version, iv, tag, data] = stored.split(".");
  if (version !== PREFIX || !iv || !tag || !data) return "";
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyMaterial(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function keyHint(plain: string): string {
  if (!plain) return "";
  return `••••${plain.slice(-4)}`;
}

export function cleanApiKey(value: string): string | null {
  const key = value.trim();
  if (key.length < 8 || key.length > 400 || /\s/.test(key)) return null;
  return key;
}

export async function readSpaceKeys(space: Pick<Space, "kind" | "id">): Promise<{ musicAi: string; aiode: string }> {
  const rows = await sql<KeyRow>(
    "select music_ai_key, aiode_key from space_api_keys where owner_kind = $1 and owner_id = $2",
    [space.kind, space.id],
  );
  return {
    musicAi: decryptSecret(rows[0]?.music_ai_key ?? ""),
    aiode: decryptSecret(rows[0]?.aiode_key ?? ""),
  };
}

export async function spaceKeyStatus(space: Pick<Space, "kind" | "id">): Promise<SpaceKeyStatus> {
  const keys = await readSpaceKeys(space);
  return {
    musicAi: { configured: keys.musicAi !== "", hint: keyHint(keys.musicAi) },
    aiode: { configured: keys.aiode !== "", hint: keyHint(keys.aiode) },
  };
}

export async function canEditSpaceKeys(user: SessionUser, space: Space): Promise<boolean> {
  if (space.kind === "user") return space.id === user.id;
  if (user.is_superadmin) return true;
  const mine = await membership(space.kind, space.id, user.id);
  return mine?.role === "admin";
}

export async function canViewSpaceKeys(user: SessionUser, space: Space): Promise<boolean> {
  if (space.kind === "user") return space.id === user.id;
  if (user.is_superadmin) return true;
  return (await membership(space.kind, space.id, user.id)) !== null;
}

export async function writeSpaceKeys(
  space: Pick<Space, "kind" | "id">,
  patch: { musicAi?: string | null; aiode?: string | null },
  userId: string,
): Promise<void> {
  const rows = await sql<KeyRow>(
    "select music_ai_key, aiode_key from space_api_keys where owner_kind = $1 and owner_id = $2",
    [space.kind, space.id],
  );
  const musicAi = patch.musicAi === undefined
    ? (rows[0]?.music_ai_key ?? "")
    : patch.musicAi === null
      ? ""
      : encryptSecret(patch.musicAi);
  const aiode = patch.aiode === undefined
    ? (rows[0]?.aiode_key ?? "")
    : patch.aiode === null
      ? ""
      : encryptSecret(patch.aiode);

  if (rows[0]) {
    await sql(
      `update space_api_keys
          set music_ai_key = $3, aiode_key = $4, updated_by = $5, updated_at = CURRENT_TIMESTAMP
        where owner_kind = $1 and owner_id = $2`,
      [space.kind, space.id, musicAi, aiode, userId],
    );
    return;
  }
  await sql(
    `insert into space_api_keys (owner_kind, owner_id, music_ai_key, aiode_key, updated_by)
     values ($1, $2, $3, $4, $5)`,
    [space.kind, space.id, musicAi, aiode, userId],
  );
}

export async function jobSpace(
  ownerKind: string,
  ownerId: string,
  workId: string,
  fallback: Space,
): Promise<Pick<Space, "kind" | "id">> {
  if ((ownerKind === "user" || ownerKind === "workflow" || ownerKind === "band") && ownerId) {
    return { kind: ownerKind, id: ownerId };
  }
  const works = await sql<{ owner_kind: string; owner_id: string }>(
    "select owner_kind, owner_id from works where id = $1",
    [workId],
  );
  const work = works[0];
  if (work && (work.owner_kind === "user" || work.owner_kind === "workflow" || work.owner_kind === "band") && work.owner_id) {
    return { kind: work.owner_kind, id: work.owner_id };
  }
  return { kind: fallback.kind, id: fallback.id };
}
