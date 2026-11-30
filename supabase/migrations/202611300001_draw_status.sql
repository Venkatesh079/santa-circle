begin;
alter table santa_app.assignments add column if not exists revealed integer not null default 0;
commit;
