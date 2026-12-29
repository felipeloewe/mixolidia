create table if not exists styles (
  id varchar(64) primary key,
  name varchar(80) not null,
  created_at datetime not null default current_timestamp,
  unique key styles_name_uq (name)
);

create table if not exists artists (
  id varchar(64) primary key,
  name varchar(120) not null,
  created_at datetime not null default current_timestamp,
  unique key artists_name_uq (name)
);

create table if not exists artist_styles (
  artist_id varchar(64) not null,
  style_id varchar(64) not null,
  primary key (artist_id, style_id),
  constraint artist_styles_artist_fk foreign key (artist_id) references artists(id) on delete cascade,
  constraint artist_styles_style_fk foreign key (style_id) references styles(id) on delete cascade
);

alter table works add column artist_id varchar(64) null;
alter table works add column style_id varchar(64) null;
alter table works add constraint works_artist_fk foreign key (artist_id) references artists(id);
alter table works add constraint works_style_fk foreign key (style_id) references styles(id);
create index works_artist_id_idx on works (artist_id);
create index works_style_id_idx on works (style_id);
