alter table works add column if not exists status text not null default 'active';

create table if not exists work_log (
  id text primary key,
  work_id text not null,
  title text not null,
  artist text not null default '',
  action text not null,
  owner_kind text not null default '',
  owner_id text not null default '',
  is_sample boolean not null default false,
  actor_id text not null default '',
  actor_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists work_log_created_idx on work_log (created_at desc);
