create table if not exists stem_jobs (
  id text primary key,
  work_id text not null references works(id) on delete cascade,
  remote_job_id text not null,
  status text not null,
  error text not null default '',
  source_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists stem_jobs_work_idx on stem_jobs (work_id, created_at);
