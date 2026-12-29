create table if not exists space_api_keys (
  owner_kind varchar(16) not null,
  owner_id varchar(64) not null,
  music_ai_key text not null,
  aiode_key text not null,
  updated_by varchar(64) not null default '',
  updated_at datetime not null default current_timestamp,
  primary key (owner_kind, owner_id)
);

alter table stem_jobs add column owner_kind varchar(16) not null default '';
alter table stem_jobs add column owner_id varchar(64) not null default '';

alter table accompany_jobs add column owner_kind varchar(16) not null default '';
alter table accompany_jobs add column owner_id varchar(64) not null default '';
