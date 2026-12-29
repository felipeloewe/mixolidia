import { guard } from "@/lib/guard";
import { sql } from "@/lib/db";
import { deleteWork, loadManagedWork, restoreWork } from "@/lib/work-log";
import { deletePlaylist, loadManagedPlaylist, restorePlaylist } from "@/lib/playlist-log";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const paused = await sql(
    `select w.id, w.title, coalesce(a.name, w.artist) as artist, w.is_sample
       from works w
       left join artists a on a.id = w.artist_id
      where w.status = 'paused'
        and w.app = $3
        and (w.is_sample = true or w.owner_kind = '' or (w.owner_kind = $1 and w.owner_id = $2))
      order by w.title asc`,
    [auth.space.kind, auth.space.id, auth.app],
  );
  const pausedPlaylists = await sql(
    `select p.id, p.name, p.is_sample
       from playlists p
      where p.status = 'paused'
        and p.app = $3
        and (p.is_sample = true or p.owner_kind = '' or (p.owner_kind = $1 and p.owner_id = $2))
      order by p.name asc`,
    [auth.space.kind, auth.space.id, auth.app],
  );
  const log = await sql(
    `select id, work_id, title, artist, action, actor_name, created_at, 'song' as kind
       from work_log
      where app = $3
        and (is_sample = true or owner_kind = '' or (owner_kind = $1 and owner_id = $2))
      order by created_at desc`,
    [auth.space.kind, auth.space.id, auth.app],
  );
  const playlistLog = await sql(
    `select id, playlist_id, name as title, '' as artist, action, actor_name, created_at, 'playlist' as kind
       from playlist_log
      where app = $3
        and (is_sample = true or owner_kind = '' or (owner_kind = $1 and owner_id = $2))
      order by created_at desc`,
    [auth.space.kind, auth.space.id, auth.app],
  );
  const history = [...log, ...playlistLog].sort((a, b) => {
    const left = String((a as { created_at: string }).created_at);
    const right = String((b as { created_at: string }).created_at);
    return right.localeCompare(left);
  });
  return Response.json({ paused, pausedPlaylists, log: history });
}

export async function POST(request: Request) {
  const auth = await guard(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json().catch(() => null)) as {
    workId?: string;
    playlistId?: string;
    action?: string;
  } | null;

  if (body?.playlistId) {
    const playlist = await loadManagedPlaylist(body.playlistId, auth.space, auth.app);
    if (!playlist || playlist.status !== "paused") {
      return Response.json({ error: "Esa playlist no está en pausa." }, { status: 404 });
    }
    if (body.action === "restore") {
      await restorePlaylist(playlist, auth.user);
      return Response.json({ ok: true });
    }
    if (body.action === "delete") {
      await deletePlaylist(playlist, auth.user);
      return Response.json({ ok: true });
    }
    return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
  }

  const work = await loadManagedWork(body?.workId ?? "", auth.space, auth.app);
  if (!work || work.status !== "paused") {
    return Response.json({ error: "Esa canción no está en pausa." }, { status: 404 });
  }
  if (body?.action === "restore") {
    await restoreWork(work, auth.user);
    return Response.json({ ok: true });
  }
  if (body?.action === "delete") {
    await deleteWork(work, auth.user);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "No se entendió el cambio." }, { status: 400 });
}
