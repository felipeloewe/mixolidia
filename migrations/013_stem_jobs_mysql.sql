create table if not exists stem_jobs (
  id varchar(64) primary key,
  work_id varchar(64) not null,
  remote_job_id varchar(80) not null,
  status varchar(24) not null,
  error varchar(240) not null default '',
  source_name varchar(120) not null default '',
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint stem_jobs_work_fk foreign key (work_id) references works(id) on delete cascade
);

create index stem_jobs_work_idx on stem_jobs (work_id, created_at);
