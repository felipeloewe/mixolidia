alter table work_tracks add column if not exists bass_high real not null default 0;
alter table work_tracks add column if not exists mid_high real not null default 0;
alter table work_tracks add column if not exists treble_high real not null default 0;
