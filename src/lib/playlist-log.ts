import type { SessionUser, Space } from "./auth";
import { ownedBy } from "./access";
import { sql } from "./db";
import type { AppId } from "./hosts";
import { newId } from "./ids";

export type PlaylistRecord = {
  id: string;
  name: string;
  owner_kind: string;
  owner_id: string;
  is_sample: boolean | number;
  status: string;
  dj_crossfade_seconds: number;
  app: string;
};

export const DJ_TRANSITIONS = ["cut", "crossfade", "fade", "echo"] as const;
export type DjTransition = (typeof DJ_TRANSITIONS)[number];

export function isDjTransition(value: string): value is DjTransition {
  return (DJ_TRANSITIONS as readonly string[]).includes(value);
}

export const DJ_EFFECTS = ["none", "echo", "filter", "radio"] as const;
export type DjEffect = (typeof DJ_EFFECTS)[number];

export function isDjEffect(value: string): value is DjEffect {
  return (DJ_EFFECTS as readonly string[]).includes(value);
}

export async function loadManagedPlaylist(id: string, space: Space, app: AppId = "playlist"): Promise<PlaylistRecord | null> {
  const rows = await sql<PlaylistRecord>(
    "select id, name, owner_kind, owner_id, is_sample, status, dj_crossfade_seconds, app from playlists where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row || (row.app || "playlist") !== app) return null;
  if (!ownedBy(space, row.owner_kind, row.owner_id, row.is_sample === true || row.is_sample === 1)) return null;
  return row;
}

export async function writePlaylistLog(
  playlist: PlaylistRecord,
  action: "paused" | "deleted" | "restored",
  actor: SessionUser,
) {
  await sql(
    `insert into playlist_log
      (id, playlist_id, name, action, owner_kind, owner_id, is_sample, actor_id, actor_name, app)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      newId("plog"),
      playlist.id,
      playlist.name,
      action,
      playlist.owner_kind,
      playlist.owner_id,
      playlist.is_sample === true || playlist.is_sample === 1,
      actor.id,
      actor.name,
      playlist.app || "playlist",
    ],
  );
}

export async function pausePlaylist(playlist: PlaylistRecord, actor: SessionUser) {
  await sql("update playlists set status = 'paused' where id = $1", [playlist.id]);
  await writePlaylistLog(playlist, "paused", actor);
}

export async function restorePlaylist(playlist: PlaylistRecord, actor: SessionUser) {
  await sql("update playlists set status = 'active' where id = $1", [playlist.id]);
  await writePlaylistLog(playlist, "restored", actor);
}

export async function deletePlaylist(playlist: PlaylistRecord, actor: SessionUser) {
  await writePlaylistLog(playlist, "deleted", actor);
  await sql("delete from playlists where id = $1", [playlist.id]);
}
