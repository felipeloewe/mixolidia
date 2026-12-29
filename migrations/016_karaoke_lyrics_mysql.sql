create table if not exists karaoke_lyrics (
  work_id varchar(64) primary key,
  lyrics mediumtext not null,
  singer_mode varchar(16) not null default 'solista',
  updated_at datetime not null default current_timestamp,
  constraint karaoke_lyrics_work_fk foreign key (work_id) references works(id) on delete cascade
);
