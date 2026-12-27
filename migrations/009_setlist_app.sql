alter table users add column if not exists setlist_access boolean not null default false;
update users set setlist_access = true where is_superadmin = true;

alter table works add column if not exists app text not null default 'playlist';
alter table works add column if not exists song_kind text not null default '';
alter table playlists add column if not exists app text not null default 'playlist';
alter table setlists add column if not exists app text not null default 'playlist';
alter table work_log add column if not exists app text not null default 'playlist';
alter table playlist_log add column if not exists app text not null default 'playlist';

create index if not exists works_app_idx on works (app);
create index if not exists playlists_app_idx on playlists (app);
create index if not exists setlists_app_idx on setlists (app);
