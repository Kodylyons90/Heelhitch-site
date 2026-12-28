create table if not exists colors (
  id bigserial primary key,
  name text not null unique,
  hex text not null,
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into colors (name, hex, available, sort_order)
select 'Black', '#1C1C1C', true, 1
where not exists (select 1 from colors where name = 'Black');

insert into colors (name, hex, available, sort_order)
select 'Natural', '#CDBFA8', true, 2
where not exists (select 1 from colors where name = 'Natural');

alter table orders add column if not exists color_name text;
alter table orders add column if not exists color_hex text;

alter table custom_requests add column if not exists color_id bigint;
alter table custom_requests add column if not exists color_hex text;
alter table custom_requests add column if not exists match_name text;
alter table custom_requests add column if not exists match_hex text;
alter table custom_requests add column if not exists request_kind text;

create table if not exists color_match_requests (
  id bigserial primary key,
  name text not null,
  email text not null,
  quantity integer not null,
  source text not null,
  match_name text,
  match_hex text,
  notes text,
  file_name text,
  file_type text,
  file_bytes bytea,
  created_at timestamptz not null default now()
);

create index if not exists color_match_requests_created_at_idx on color_match_requests (created_at desc);
