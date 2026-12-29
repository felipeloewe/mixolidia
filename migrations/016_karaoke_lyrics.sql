create table if not exists karaoke_lyrics (
  work_id text primary key references works(id) on delete cascade,
  lyrics text not null default '',
  singer_mode text not null default 'solista',
  updated_at timestamptz not null default now()
);
