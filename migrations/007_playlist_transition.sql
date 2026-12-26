alter table playlists add column if not exists dj_transition text not null default 'cut';

update playlists
   set dj_transition = 'crossfade'
 where dj_crossfade_seconds > 0
   and dj_transition = 'cut';
