create table if not exists works (
  id varchar(64) primary key,
  title varchar(120) not null,
  artist varchar(120) not null default '',
  notes varchar(500) not null default '',
  is_sample tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp
);

create table if not exists versions (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  name varchar(80) not null,
  file_name varchar(120) not null,
  mime_type varchar(80) not null,
  duration_seconds int null,
  byte_size int not null,
  audio longblob not null,
  is_sample tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp,
  constraint versions_work_fk foreign key (work_id) references works(id) on delete cascade
);

create index versions_work_id_idx on versions (work_id);

create table if not exists playlists (
  id varchar(64) primary key,
  name varchar(80) not null,
  created_at datetime not null default current_timestamp
);

create table if not exists playlist_items (
  id varchar(64) primary key,
  playlist_id varchar(64) not null,
  version_id varchar(64) not null,
  position int not null,
  constraint playlist_items_playlist_fk foreign key (playlist_id) references playlists(id) on delete cascade,
  constraint playlist_items_version_fk foreign key (version_id) references versions(id) on delete cascade
);

create index playlist_items_playlist_idx on playlist_items (playlist_id, position);

create table if not exists setlists (
  id varchar(64) primary key,
  name varchar(80) not null,
  venue varchar(80) not null default '',
  show_date date null,
  notes varchar(500) not null default '',
  created_at datetime not null default current_timestamp
);

create table if not exists setlist_items (
  id varchar(64) primary key,
  setlist_id varchar(64) not null,
  version_id varchar(64) not null,
  position int not null,
  stage_note varchar(240) not null default '',
  constraint setlist_items_setlist_fk foreign key (setlist_id) references setlists(id) on delete cascade,
  constraint setlist_items_version_fk foreign key (version_id) references versions(id) on delete cascade
);

create index setlist_items_setlist_idx on setlist_items (setlist_id, position);
