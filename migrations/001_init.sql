create table if not exists works (
  id text primary key,
  title text not null,
  artist text not null default '',
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists versions (
  id text primary key,
  work_id text not null references works(id) on delete cascade,
  name text not null,
  file_name text not null,
  mime_type text not null,
  duration_seconds integer,
  byte_size integer not null,
  audio bytea not null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists versions_work_id_idx on versions (work_id);

create table if not exists playlists (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists playlist_items (
  id text primary key,
  playlist_id text not null references playlists(id) on delete cascade,
  version_id text not null references versions(id) on delete cascade,
  position integer not null
);

create index if not exists playlist_items_playlist_idx on playlist_items (playlist_id, position);

create table if not exists setlists (
  id text primary key,
  name text not null,
  venue text not null default '',
  show_date date,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists setlist_items (
  id text primary key,
  setlist_id text not null references setlists(id) on delete cascade,
  version_id text not null references versions(id) on delete cascade,
  position integer not null,
  stage_note text not null default ''
);

create index if not exists setlist_items_setlist_idx on setlist_items (setlist_id, position);
