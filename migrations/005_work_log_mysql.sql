alter table works add column status varchar(20) not null default 'active';

create table if not exists work_log (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  title varchar(120) not null,
  artist varchar(120) not null default '',
  action varchar(20) not null,
  owner_kind varchar(20) not null default '',
  owner_id varchar(64) not null default '',
  is_sample tinyint(1) not null default 0,
  actor_id varchar(64) not null default '',
  actor_name varchar(120) not null default '',
  created_at datetime not null default current_timestamp
);

create index work_log_created_idx on work_log (created_at);
