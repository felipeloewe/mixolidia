create table if not exists work_tracks (
  id text primary key,
  work_id text not null references works(id) on delete cascade,
  name text not null,
  file_name text not null,
  mime_type text not null,
  byte_size integer not null,
  audio bytea not null,
  position integer not null,
  volume real not null default 1,
  muted boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists work_tracks_work_idx on work_tracks (work_id, position);
