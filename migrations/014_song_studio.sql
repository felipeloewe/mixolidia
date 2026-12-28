create table if not exists song_studios (
  work_id text primary key references works(id) on delete cascade,
  idea text not null default '',
  lyrics text not null default '',
  style text not null default '',
  likes text not null default '',
  help text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists song_studio_versions (
  id text primary key,
  work_id text not null references works(id) on delete cascade,
  name text not null,
  idea text not null default '',
  lyrics text not null default '',
  style text not null default '',
  likes text not null default '',
  help text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists song_studio_versions_work_idx on song_studio_versions (work_id, created_at);

create table if not exists song_studio_messages (
  id text primary key,
  work_id text not null references works(id) on delete cascade,
  role text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists song_studio_messages_work_idx on song_studio_messages (work_id, created_at);

create table if not exists accompany_jobs (
  id text primary key,
  work_id text not null references works(id) on delete cascade,
  remote_job_id text not null,
  status text not null,
  error text not null default '',
  instrument text not null,
  track_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists accompany_jobs_work_idx on accompany_jobs (work_id, created_at);
