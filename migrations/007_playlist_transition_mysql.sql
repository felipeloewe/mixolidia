alter table playlists add column dj_transition varchar(20) not null default 'cut';

update playlists
   set dj_transition = 'crossfade'
 where dj_crossfade_seconds > 0
   and dj_transition = 'cut';
