create table if not exists design_requests (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  status text not null,
  model_id text not null,
  params_json text not null,
  issues_json text,
  flags_json text,
  strain real,
  review_label text not null,
  preview_token text not null,
  collar_name text,
  collar_type text,
  collar_bytes bytea,
  logo_name text,
  logo_type text,
  logo_bytes bytea,
  reference_name text,
  reference_type text,
  reference_bytes bytea,
  stl_bytes bytea,
  step_bytes bytea
);

create table if not exists chat_uploads (
  id bigserial primary key,
  session_id text not null,
  created_at timestamptz not null default now(),
  file_name text,
  file_type text not null,
  file_bytes bytea not null
);
