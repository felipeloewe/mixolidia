alter table playlist_items add column if not exists mix_volume real not null default 1;
alter table playlist_items add column if not exists mix_bass real not null default 0;
alter table playlist_items add column if not exists mix_mid real not null default 0;
alter table playlist_items add column if not exists mix_treble real not null default 0;
