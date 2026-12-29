create table if not exists work_tracks (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  name varchar(80) not null,
  file_name varchar(120) not null,
  mime_type varchar(80) not null,
  byte_size int not null,
  audio longblob not null,
  position int not null,
  volume double not null default 1,
  muted tinyint(1) not null default 0,
  is_sample tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp,
  constraint work_tracks_work_fk foreign key (work_id) references works(id) on delete cascade
);

create index work_tracks_work_idx on work_tracks (work_id, position);
