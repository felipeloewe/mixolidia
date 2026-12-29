create table if not exists users (
  id varchar(64) primary key,
  email varchar(190) not null,
  name varchar(120) not null,
  password_hash varchar(200) not null,
  status varchar(20) not null,
  is_superadmin tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp,
  unique key users_email_uq (email)
);

create table if not exists sessions (
  id varchar(64) primary key,
  user_id varchar(64) not null,
  token_hash varchar(64) not null,
  expires_at datetime not null,
  created_at datetime not null default current_timestamp,
  unique key sessions_token_uq (token_hash),
  constraint sessions_user_fk foreign key (user_id) references users(id) on delete cascade
);

create table if not exists auth_tokens (
  id varchar(64) primary key,
  user_id varchar(64) not null,
  purpose varchar(20) not null,
  token_hash varchar(64) not null,
  expires_at datetime not null,
  attempts int not null default 0,
  used_at datetime null,
  created_at datetime not null default current_timestamp,
  constraint auth_tokens_user_fk foreign key (user_id) references users(id) on delete cascade
);

create index auth_tokens_user_idx on auth_tokens (user_id, purpose);

create table if not exists workflows (
  id varchar(64) primary key,
  name varchar(80) not null,
  created_by varchar(64) not null,
  created_at datetime not null default current_timestamp,
  constraint workflows_user_fk foreign key (created_by) references users(id)
);

create table if not exists workflow_members (
  workflow_id varchar(64) not null,
  user_id varchar(64) not null,
  role varchar(20) not null,
  created_at datetime not null default current_timestamp,
  primary key (workflow_id, user_id),
  constraint workflow_members_workflow_fk foreign key (workflow_id) references workflows(id) on delete cascade,
  constraint workflow_members_user_fk foreign key (user_id) references users(id) on delete cascade
);

create table if not exists bands (
  id varchar(64) primary key,
  name varchar(80) not null,
  created_by varchar(64) not null,
  created_at datetime not null default current_timestamp,
  constraint bands_user_fk foreign key (created_by) references users(id)
);

create table if not exists band_members (
  band_id varchar(64) not null,
  user_id varchar(64) not null,
  role varchar(20) not null,
  created_at datetime not null default current_timestamp,
  primary key (band_id, user_id),
  constraint band_members_band_fk foreign key (band_id) references bands(id) on delete cascade,
  constraint band_members_user_fk foreign key (user_id) references users(id) on delete cascade
);

create table if not exists invites (
  id varchar(64) primary key,
  kind varchar(20) not null,
  group_id varchar(64) not null,
  email varchar(190) not null,
  invited_by varchar(64) not null,
  status varchar(20) not null,
  created_at datetime not null default current_timestamp,
  constraint invites_user_fk foreign key (invited_by) references users(id)
);

create index invites_email_idx on invites (email, status);

alter table works add column owner_kind varchar(20) not null default '';
alter table works add column owner_id varchar(64) not null default '';
alter table playlists add column owner_kind varchar(20) not null default '';
alter table playlists add column owner_id varchar(64) not null default '';
alter table playlists add column is_sample tinyint(1) not null default 0;
alter table setlists add column owner_kind varchar(20) not null default '';
alter table setlists add column owner_id varchar(64) not null default '';
alter table setlists add column is_sample tinyint(1) not null default 0;

update playlists set is_sample = 1 where id = 'pl_ensayo';
update setlists set is_sample = 1 where id = 'sl_sala';
