import type { Space } from "./auth";
import { sql, usingMysql } from "./db";
import type { AppId } from "./hosts";

function visible(alias: string, sample: string, kindParam = "$3", idParam = "$4"): string {
  return `(${alias}.${sample} = true or ${alias}.owner_kind = '' or (${alias}.owner_kind = ${kindParam} and ${alias}.owner_id = ${idParam}))`;
}

export type WorkRow = {
  id: string;
  title: string;
  artist: string;
  artist_id: string | null;
  style_id: string | null;
  style_name: string | null;
  song_kind: string;
  spotify_url: string;
  youtube_url: string;
  notes: string;
  is_sample: boolean;
  version_count: number;
  track_count: number;
  latest_version_id: string | null;
  latest_version_name: string | null;
};

export type VersionRow = {
  id: string;
  work_id: string;
  work_title: string;
  work_artist: string;
  name: string;
  file_name: string;
  mime_type: string;
  duration_seconds: number | null;
  byte_size: number;
  is_sample: boolean;
  created_at: string;
};

export type StyleRow = {
  id: string;
  name: string;
  artist_count: number;
};

export type ArtistRow = {
  id: string;
  name: string;
  style_ids: string;
  style_names: string;
};

const artistName = "coalesce(a.name, w.artist)";

export async function listWorks(query: string, styleId: string, space: Space, app: AppId = "playlist"): Promise<WorkRow[]> {
  const q = `%${query.trim()}%`;
  return sql<WorkRow>(
    `select w.id, w.title, ${artistName} as artist, w.artist_id, w.style_id, s.name as style_name, w.song_kind,
            w.spotify_url, w.youtube_url, w.notes, w.is_sample,
            count(v.id) as version_count,
            (select count(*) from work_tracks t where t.work_id = w.id) as track_count,
            (select v2.id from versions v2 where v2.work_id = w.id order by v2.created_at desc limit 1) as latest_version_id,
            (select v2.name from versions v2 where v2.work_id = w.id order by v2.created_at desc limit 1) as latest_version_name
       from works w
       left join artists a on a.id = w.artist_id
       left join styles s on s.id = w.style_id
       left join versions v on v.work_id = w.id
      where ($1 = '%%' or lower(w.title) like lower($1) or lower(${artistName}) like lower($1) or lower(coalesce(s.name, '')) like lower($1))
        and ($2 = '' or w.style_id = $2 or w.song_kind = $2)
        and w.status = 'active'
        and w.app = $5
        and ${visible("w", "is_sample")}
      group by w.id, w.title, a.name, w.artist, w.artist_id, w.style_id, s.name, w.song_kind, w.spotify_url, w.youtube_url, w.notes, w.is_sample, w.created_at
      order by coalesce(s.name, 'zzz') asc, w.title asc`,
    [q, styleId, space.kind, space.id, app],
  );
}

export async function getWork(id: string, space: Space, app: AppId = "playlist") {
  const works = await sql<{
    id: string;
    title: string;
    artist: string;
    artist_id: string | null;
    style_id: string | null;
    style_name: string | null;
    song_kind: string;
    spotify_url: string;
    youtube_url: string;
    notes: string;
    is_sample: boolean;
  }>(
    `select w.id, w.title, ${artistName} as artist, w.artist_id, w.style_id, s.name as style_name, w.song_kind,
            w.spotify_url, w.youtube_url, w.notes, w.is_sample
       from works w
       left join artists a on a.id = w.artist_id
       left join styles s on s.id = w.style_id
      where w.id = $1
        and w.status = 'active'
        and w.app = $4
        and ${visible("w", "is_sample", "$2", "$3")}`,
    [id, space.kind, space.id, app],
  );
  const work = works[0];
  if (!work) return null;
  const versions = await sql<VersionRow>(
    `select v.id, v.work_id, w.title as work_title, ${artistName} as work_artist, v.name, v.file_name,
            v.mime_type, v.duration_seconds, v.byte_size, v.is_sample, v.created_at
       from versions v
       join works w on w.id = v.work_id
       left join artists a on a.id = w.artist_id
      where v.work_id = $1
      order by v.created_at asc`,
    [id],
  );
  return { ...work, versions };
}

export async function listVersions(space: Space, app: AppId = "playlist"): Promise<VersionRow[]> {
  return sql<VersionRow>(
    `select v.id, v.work_id, w.title as work_title, ${artistName} as work_artist, v.name, v.file_name,
            v.mime_type, v.duration_seconds, v.byte_size, v.is_sample, v.created_at
       from versions v
       join works w on w.id = v.work_id
       left join artists a on a.id = w.artist_id
      where w.status = 'active'
        and w.app = $3
        and ${visible("w", "is_sample", "$1", "$2")}
      order by w.title asc, v.created_at asc`,
    [space.kind, space.id, app],
  );
}

export async function listStyles(): Promise<StyleRow[]> {
  return sql<StyleRow>(
    `select s.id, s.name, count(ast.artist_id) as artist_count
       from styles s
       left join artist_styles ast on ast.style_id = s.id
      group by s.id, s.name
      order by s.name asc`,
  );
}

export async function listArtists(styleId = ""): Promise<ArtistRow[]> {
  const styleIds = usingMysql()
    ? "group_concat(ast.style_id order by st.name separator ',')"
    : "string_agg(ast.style_id, ',' order by st.name)";
  const styleNames = usingMysql()
    ? "group_concat(st.name order by st.name separator ', ')"
    : "string_agg(st.name, ', ' order by st.name)";
  return sql<ArtistRow>(
    `select a.id, a.name,
            coalesce((
              select ${styleIds}
                from artist_styles ast
                join styles st on st.id = ast.style_id
               where ast.artist_id = a.id
            ), '') as style_ids,
            coalesce((
              select ${styleNames}
                from artist_styles ast
                join styles st on st.id = ast.style_id
               where ast.artist_id = a.id
            ), '') as style_names
       from artists a
      where ($1 = '' or exists (
        select 1 from artist_styles ast where ast.artist_id = a.id and ast.style_id = $1
      ))
      order by a.name asc`,
    [styleId],
  );
}
