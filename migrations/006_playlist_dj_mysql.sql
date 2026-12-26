alter table playlists add column status varchar(20) not null default 'active';
alter table playlists add column dj_crossfade_seconds double not null default 0;

alter table playlist_items add column cue_start_seconds double not null default 0;
alter table playlist_items add column cue_end_seconds double null;
alter table playlist_items add column effect varchar(20) not null default 'none';

create table if not exists playlist_log (
  id varchar(64) primary key,
  playlist_id varchar(64) not null,
  name varchar(80) not null,
  action varchar(20) not null,
  owner_kind varchar(20) not null default '',
  owner_id varchar(64) not null default '',
  is_sample tinyint(1) not null default 0,
  actor_id varchar(64) not null default '',
  actor_name varchar(120) not null default '',
  created_at datetime not null default current_timestamp
);

create index playlist_log_created_idx on playlist_log (created_at);
