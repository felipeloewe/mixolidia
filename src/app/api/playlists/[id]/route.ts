import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { guard } from "@/lib/guard";
import { collectionVisible, versionVisible } from "@/lib/access";
import type { Space } from "@/lib/auth";
import {
  deletePlaylist,
  isDjEffect,
  isDjTransition,
  loadManagedPlaylist,
  pausePlaylist,
} from "@/lib/playlist-log";

export const dynamic = "force-dynamic";

type ItemRow = {
  id: string;
  position: number;
  version_id: string;
  version_name: string;
  work_id: string;
  work_title: string;
  work_artist: string;
  duration_seconds: number | null;
  cue_start_seconds: number;
  cue_end_seconds: number | null;
  effect: string;
  mix_volume: number;
  mix_bass: number;
  mix_mid: number;
  mix_treble: number;
};

async function load(id: string) {
  const playlists = await sql<{ id: string; name: string; dj_crossfade_seconds: number; dj_transition: string }>(
    "select id, name, dj_crossfade_seconds, dj_transition from playlists where id = $1",
    [id],
  );
  const playlist = playlists[0];
  if (!playlist) return null;
  const items = await sql<ItemRow>(
    `select i.id, i.position, i.version_id, v.name as version_name, v.duration_seconds, w.id as work_id,
            w.title as work_title, coalesce(a.name, w.artist) as work_artist,
            i.cue_start_seconds, i.cue_end_seconds, i.effect,
            i.mix_volume, i.mix_bass, i.mix_mid, i.mix_treble
       from playlist_items i
       join versions v on v.id = i.version_id
       join works w on w.id = v.work_id
       left join artists a on a.id = w.artist_id
      where i.playlist_id = $1
        and w.status = 'active'
      order by i.position asc`,
    [id],
  );
  return { ...playlist, items };
}

async function renumber(playlistId: string, orderedIds: string[]) {
  for (let index = 0; index < orderedIds.length; index += 1) {
    await sql("update playlist_items set position = $2 where id = $1 and playlist_id = $3", [
      orderedIds[index],
      index,
      playlistId,
    ]);
  }
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await collectionVisible("playlists", id, auth.space, auth.app))) {
    return Response.json({ error: "No está esa playlist." }, { status: 404 });
  }
  const playlist = await load(id);
  if (!playlist) return Response.json({ error: "No está esa playlist." }, { status: 404 });
  return Response.json({ playlist });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  if (!(await collectionVisible("playlists", id, auth.space, auth.app))) {
    return Response.json({ error: "No está esa playlist." }, { status: 404 });
  }
  const playlist = await load(id);
  if (!playlist) return Response.json({ error: "No está esa playlist." }, { status: 404 });
  const space: Space = auth.space;
  const body = (await request.json().catch(() => null)) as
    | {
        versionId?: string;
        itemId?: string;
        direction?: "up" | "down";
        position?: number;
        remove?: boolean;
        action?: string;
        crossfade?: number;
        transition?: string;
        cues?: {
          id: string;
          cueStart?: number;
          cueEnd?: number | null;
          effect?: string;
          volume?: number;
          bass?: number;
          mid?: number;
          treble?: number;
        }[];
      }
    | null;

  if (body?.action === "pause") {
    const managed = await loadManagedPlaylist(id, auth.space, auth.app);
    if (!managed || managed.status !== "active") {
      return Response.json({ error: "No está esa playlist." }, { status: 404 });
    }
    await pausePlaylist(managed, auth.user);
    return Response.json({ ok: true });
  }

  if (body?.action === "dj") {
    const transition = body.transition ?? "cut";
    if (!isDjTransition(transition)) {
      return Response.json({ error: "Esa transición no está disponible." }, { status: 400 });
    }
    const crossfade = Number(body.crossfade ?? 0);
    if (!Number.isFinite(crossfade) || crossfade < 0 || crossfade > 12) {
      return Response.json({ error: "La transición tiene que durar entre 0 y 12 segundos." }, { status: 400 });
    }
    if (transition !== "cut" && crossfade < 1) {
      return Response.json({ error: "Una transición suave necesita al menos 1 segundo." }, { status: 400 });
    }
    const cues = Array.isArray(body.cues) ? body.cues : [];
    const known = new Set(playlist.items.map((item) => item.id));
    for (const cue of cues) {
      if (!known.has(cue.id)) return Response.json({ error: "Hay un tema que no está en la playlist." }, { status: 400 });
      const start = Number(cue.cueStart ?? 0);
      const end = cue.cueEnd === null || cue.cueEnd === undefined ? null : Number(cue.cueEnd);
      const effect = cue.effect ?? "none";
      if (!Number.isFinite(start) || start < 0 || start > 60 * 60) {
        return Response.json({ error: "El inicio del corte no es válido." }, { status: 400 });
      }
      if (end !== null && (!Number.isFinite(end) || end <= start || end > 60 * 60)) {
        return Response.json({ error: "El corte tiene que ser posterior al inicio." }, { status: 400 });
      }
      if (!isDjEffect(effect)) return Response.json({ error: "Ese efecto no está disponible." }, { status: 400 });
      const volume = Number(cue.volume ?? 1);
      const bass = Number(cue.bass ?? 0);
      const mid = Number(cue.mid ?? 0);
      const treble = Number(cue.treble ?? 0);
      if (!Number.isFinite(volume) || volume < 0 || volume > 1.5) {
        return Response.json({ error: "El volumen tiene que estar entre 0 y 150%." }, { status: 400 });
      }
      if (![bass, mid, treble].every((value) => Number.isFinite(value) && value >= -12 && value <= 12)) {
        return Response.json({ error: "Graves, medios y agudos van de -12 a 12." }, { status: 400 });
      }
      await sql(
        `update playlist_items
            set cue_start_seconds = $2, cue_end_seconds = $3, effect = $4,
                mix_volume = $5, mix_bass = $6, mix_mid = $7, mix_treble = $8
          where id = $1 and playlist_id = $9`,
        [cue.id, start, end, effect, volume, bass, mid, treble, id],
      );
    }
    await sql("update playlists set dj_crossfade_seconds = $2, dj_transition = $3 where id = $1", [
      id,
      transition === "cut" ? 0 : crossfade,
      transition,
    ]);
    return Response.json({ ok: true });
  }

  if (body?.remove && body.itemId) {
    await sql("delete from playlist_items where id = $1 and playlist_id = $2", [body.itemId, id]);
    const left = await sql<{ id: string }>(
      "select id from playlist_items where playlist_id = $1 order by position asc",
      [id],
    );
    await renumber(id, left.map((item) => item.id));
    return Response.json({ ok: true });
  }

  if (body?.itemId && typeof body.position === "number") {
    const items = await sql<{ id: string }>(
      "select id from playlist_items where playlist_id = $1 order by position asc",
      [id],
    );
    const from = items.findIndex((item) => item.id === body.itemId);
    const target = Math.round(body.position);
    if (from < 0 || target < 0 || target >= items.length) {
      return Response.json({ error: "Esa posición no está en la playlist." }, { status: 400 });
    }
    const ordered = items.map((item) => item.id);
    const [moved] = ordered.splice(from, 1);
    ordered.splice(target, 0, moved);
    await renumber(id, ordered);
    return Response.json({ ok: true });
  }

  if (body?.itemId && (body.direction === "up" || body.direction === "down")) {
    const items = await sql<{ id: string; position: number }>(
      "select id, position from playlist_items where playlist_id = $1 order by position asc",
      [id],
    );
    const index = items.findIndex((item) => item.id === body.itemId);
    const swapWith = body.direction === "up" ? index - 1 : index + 1;
    if (index >= 0 && swapWith >= 0 && swapWith < items.length) {
      const current = items[index];
      const other = items[swapWith];
      await sql("update playlist_items set position = $2 where id = $1", [current.id, other.position]);
      await sql("update playlist_items set position = $2 where id = $1", [other.id, current.position]);
    }
    return Response.json({ ok: true });
  }

  const versionId = body?.versionId ?? "";
  if (!(await versionVisible(versionId, space, auth.app))) return Response.json({ error: "Elige una versión." }, { status: 400 });
  const max = await sql<{ n: number | null }>(
    "select max(position) as n from playlist_items where playlist_id = $1",
    [id],
  );
  await sql(
    "insert into playlist_items (id, playlist_id, version_id, position) values ($1, $2, $3, $4)",
    [newId("pli"), id, versionId, (max[0]?.n ?? -1) + 1],
  );
  return Response.json({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const { id } = await context.params;
  const playlist = await loadManagedPlaylist(id, auth.space, auth.app);
  if (!playlist || playlist.status !== "active") {
    return Response.json({ error: "No está esa playlist." }, { status: 404 });
  }
  await deletePlaylist(playlist, auth.user);
  return Response.json({ ok: true });
}
