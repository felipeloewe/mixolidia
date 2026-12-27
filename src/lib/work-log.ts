import type { SessionUser, Space } from "./auth";
import { ownedBy } from "./access";
import { sql } from "./db";
import type { AppId } from "./hosts";
import { newId } from "./ids";

export type WorkRecord = {
  id: string;
  title: string;
  artist: string;
  owner_kind: string;
  owner_id: string;
  is_sample: boolean | number;
  status: string;
  app: string;
};

export async function loadManagedWork(id: string, space: Space, app: AppId = "playlist"): Promise<WorkRecord | null> {
  const rows = await sql<WorkRecord>(
    "select id, title, artist, owner_kind, owner_id, is_sample, status, app from works where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row || (row.app || "playlist") !== app) return null;
  if (!ownedBy(space, row.owner_kind, row.owner_id, row.is_sample === true || row.is_sample === 1)) return null;
  return row;
}

export async function writeWorkLog(work: WorkRecord, action: "paused" | "deleted" | "restored", actor: SessionUser) {
  await sql(
    `insert into work_log
      (id, work_id, title, artist, action, owner_kind, owner_id, is_sample, actor_id, actor_name, app)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      newId("log"),
      work.id,
      work.title,
      work.artist,
      action,
      work.owner_kind,
      work.owner_id,
      work.is_sample === true || work.is_sample === 1,
      actor.id,
      actor.name,
      work.app || "playlist",
    ],
  );
}

export async function pauseWork(work: WorkRecord, actor: SessionUser) {
  await sql("update works set status = 'paused' where id = $1", [work.id]);
  await writeWorkLog(work, "paused", actor);
}

export async function restoreWork(work: WorkRecord, actor: SessionUser) {
  await sql("update works set status = 'active' where id = $1", [work.id]);
  await writeWorkLog(work, "restored", actor);
}

export async function deleteWork(work: WorkRecord, actor: SessionUser) {
  await writeWorkLog(work, "deleted", actor);
  await sql("delete from works where id = $1", [work.id]);
}
