import { sql } from "./db";

export type WorkRow = {
  id: string;
  title: string;
  artist: string;
  notes: string;
  is_sample: boolean;
  version_count: number;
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

export async function listWorks(query = ""): Promise<WorkRow[]> {
  const q = `%${query.trim()}%`;
  return sql<WorkRow>(
    `select w.id, w.title, w.artist, w.notes, w.is_sample,
            count(v.id) as version_count,
            (select v2.id from versions v2 where v2.work_id = w.id order by v2.created_at desc limit 1) as latest_version_id,
            (select v2.name from versions v2 where v2.work_id = w.id order by v2.created_at desc limit 1) as latest_version_name
       from works w
       left join versions v on v.work_id = w.id
      where ($1 = '%%' or lower(w.title) like lower($1) or lower(w.artist) like lower($1))
      group by w.id, w.title, w.artist, w.notes, w.is_sample, w.created_at
      order by w.created_at desc`,
    [q],
  );
}

export async function getWork(id: string) {
  const works = await sql<{
    id: string;
    title: string;
    artist: string;
    notes: string;
    is_sample: boolean;
  }>("select id, title, artist, notes, is_sample from works where id = $1", [id]);
  const work = works[0];
  if (!work) return null;
  const versions = await sql<VersionRow>(
    `select v.id, v.work_id, w.title as work_title, w.artist as work_artist, v.name, v.file_name,
            v.mime_type, v.duration_seconds, v.byte_size, v.is_sample, v.created_at
       from versions v
       join works w on w.id = v.work_id
      where v.work_id = $1
      order by v.created_at asc`,
    [id],
  );
  return { ...work, versions };
}

export async function listVersions(): Promise<VersionRow[]> {
  return sql<VersionRow>(
    `select v.id, v.work_id, w.title as work_title, w.artist as work_artist, v.name, v.file_name,
            v.mime_type, v.duration_seconds, v.byte_size, v.is_sample, v.created_at
       from versions v
       join works w on w.id = v.work_id
      order by w.title asc, v.created_at asc`,
  );
}
