create table if not exists space_api_keys (
  owner_kind text not null,
  owner_id text not null,
  music_ai_key text not null default '',
  aiode_key text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now(),
  primary key (owner_kind, owner_id)
);

alter table stem_jobs add column if not exists owner_kind text not null default '';
alter table stem_jobs add column if not exists owner_id text not null default '';

alter table accompany_jobs add column if not exists owner_kind text not null default '';
alter table accompany_jobs add column if not exists owner_id text not null default '';
