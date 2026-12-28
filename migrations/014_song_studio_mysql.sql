create table if not exists song_studios (
  work_id varchar(64) primary key,
  idea text not null,
  lyrics mediumtext not null,
  style varchar(160) not null default '',
  likes text not null,
  help text not null,
  updated_at datetime not null default current_timestamp,
  constraint song_studios_work_fk foreign key (work_id) references works(id) on delete cascade
);

create table if not exists song_studio_versions (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  name varchar(80) not null,
  idea text not null,
  lyrics mediumtext not null,
  style varchar(160) not null default '',
  likes text not null,
  help text not null,
  created_at datetime not null default current_timestamp,
  constraint song_studio_versions_work_fk foreign key (work_id) references works(id) on delete cascade
);

create index song_studio_versions_work_idx on song_studio_versions (work_id, created_at);

create table if not exists song_studio_messages (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  role varchar(16) not null,
  body text not null,
  created_at datetime not null default current_timestamp,
  constraint song_studio_messages_work_fk foreign key (work_id) references works(id) on delete cascade
);

create index song_studio_messages_work_idx on song_studio_messages (work_id, created_at);

create table if not exists accompany_jobs (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  remote_job_id varchar(80) not null,
  status varchar(24) not null,
  error varchar(240) not null default '',
  instrument varchar(24) not null,
  track_name varchar(80) not null default '',
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint accompany_jobs_work_fk foreign key (work_id) references works(id) on delete cascade
);

create index accompany_jobs_work_idx on accompany_jobs (work_id, created_at);
