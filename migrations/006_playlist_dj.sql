alter table playlists add column if not exists status text not null default 'active';
alter table playlists add column if not exists dj_crossfade_seconds real not null default 0;

alter table playlist_items add column if not exists cue_start_seconds real not null default 0;
alter table playlist_items add column if not exists cue_end_seconds real;
alter table playlist_items add column if not exists effect text not null default 'none';

create table if not exists playlist_log (
  id text primary key,
  playlist_id text not null,
  name text not null,
  action text not null,
  owner_kind text not null default '',
  owner_id text not null default '',
  is_sample boolean not null default false,
  actor_id text not null default '',
  actor_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists playlist_log_created_idx on playlist_log (created_at desc);
