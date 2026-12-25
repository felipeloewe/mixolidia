create table if not exists users (
  id text primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  status text not null,
  is_superadmin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists auth_tokens (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  purpose text not null,
  token_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists auth_tokens_user_idx on auth_tokens (user_id, purpose);

create table if not exists workflows (
  id text primary key,
  name text not null,
  created_by text not null references users(id),
  created_at timestamptz not null default now()
);

create table if not exists workflow_members (
  workflow_id text not null references workflows(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (workflow_id, user_id)
);

create table if not exists bands (
  id text primary key,
  name text not null,
  created_by text not null references users(id),
  created_at timestamptz not null default now()
);

create table if not exists band_members (
  band_id text not null references bands(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (band_id, user_id)
);

create table if not exists invites (
  id text primary key,
  kind text not null,
  group_id text not null,
  email text not null,
  invited_by text not null references users(id),
  status text not null,
  created_at timestamptz not null default now()
);

create index if not exists invites_email_idx on invites (email, status);

alter table works add column if not exists owner_kind text not null default '';
alter table works add column if not exists owner_id text not null default '';
alter table playlists add column if not exists owner_kind text not null default '';
alter table playlists add column if not exists owner_id text not null default '';
alter table playlists add column if not exists is_sample boolean not null default false;
alter table setlists add column if not exists owner_kind text not null default '';
alter table setlists add column if not exists owner_id text not null default '';
alter table setlists add column if not exists is_sample boolean not null default false;

update playlists set is_sample = true where id = 'pl_ensayo';
update setlists set is_sample = true where id = 'sl_sala';
