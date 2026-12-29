import type { Space } from "./auth";
import type { AppId } from "./hosts";
import { sql } from "./db";

export function visibleClause(alias: string, sampleColumn: string): string {
  return `(${alias}.${sampleColumn} = true or ${alias}.owner_kind = '' or (${alias}.owner_kind = $SPACE_KIND and ${alias}.owner_id = $SPACE_ID))`;
}

export function ownedBy(space: Space, ownerKind: string, ownerId: string, isSample: boolean): boolean {
  if (isSample || ownerKind === "") return true;
  return ownerKind === space.kind && ownerId === space.id;
}

function sameApp(value: string | null | undefined, app: AppId): boolean {
  return (value || "playlist") === app;
}

export async function workVisible(workId: string, space: Space, app: AppId = "playlist"): Promise<boolean> {
  const rows = await sql<{ owner_kind: string; owner_id: string; is_sample: boolean | number; status: string; app: string }>(
    "select owner_kind, owner_id, is_sample, status, app from works where id = $1",
    [workId],
  );
  const row = rows[0];
  if (!row || row.status === "paused" || !sameApp(row.app, app)) return false;
  return ownedBy(space, row.owner_kind, row.owner_id, row.is_sample === true || row.is_sample === 1);
}

export async function versionVisible(versionId: string, space: Space, app: AppId = "playlist"): Promise<boolean> {
  const rows = await sql<{ work_id: string }>("select work_id from versions where id = $1", [versionId]);
  if (!rows[0]) return false;
  return workVisible(rows[0].work_id, space, app);
}

export async function trackVisible(trackId: string, space: Space, app: AppId = "playlist"): Promise<boolean> {
  const rows = await sql<{ work_id: string }>("select work_id from work_tracks where id = $1", [trackId]);
  if (!rows[0]) return false;
  return workVisible(rows[0].work_id, space, app);
}

export async function collectionVisible(
  table: "playlists" | "setlists",
  id: string,
  space: Space,
  app: AppId = "playlist",
): Promise<boolean> {
  if (table === "playlists") {
    const rows = await sql<{ owner_kind: string; owner_id: string; is_sample: boolean | number; status: string; app: string }>(
      "select owner_kind, owner_id, is_sample, status, app from playlists where id = $1",
      [id],
    );
    const row = rows[0];
    if (!row || row.status === "paused" || !sameApp(row.app, app)) return false;
    return ownedBy(space, row.owner_kind, row.owner_id, row.is_sample === true || row.is_sample === 1);
  }
  const rows = await sql<{ owner_kind: string; owner_id: string; is_sample: boolean | number; app: string }>(
    "select owner_kind, owner_id, is_sample, app from setlists where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row || !sameApp(row.app, app)) return false;
  return ownedBy(space, row.owner_kind, row.owner_id, row.is_sample === true || row.is_sample === 1);
}
