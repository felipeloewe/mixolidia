alter table users add column setlist_access tinyint(1) not null default 0;
update users set setlist_access = 1 where is_superadmin = 1;

alter table works add column app varchar(20) not null default 'playlist';
alter table works add column song_kind varchar(20) not null default '';
alter table playlists add column app varchar(20) not null default 'playlist';
alter table setlists add column app varchar(20) not null default 'playlist';
alter table work_log add column app varchar(20) not null default 'playlist';
alter table playlist_log add column app varchar(20) not null default 'playlist';

create index works_app_idx on works (app);
create index playlists_app_idx on playlists (app);
create index setlists_app_idx on setlists (app);
