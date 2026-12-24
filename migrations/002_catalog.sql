create table if not exists styles (
  id text primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists artists (
  id text primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists artist_styles (
  artist_id text not null references artists(id) on delete cascade,
  style_id text not null references styles(id) on delete cascade,
  primary key (artist_id, style_id)
);

alter table works add column if not exists artist_id text references artists(id);
alter table works add column if not exists style_id text references styles(id);

create index if not exists works_artist_id_idx on works (artist_id);
create index if not exists works_style_id_idx on works (style_id);
