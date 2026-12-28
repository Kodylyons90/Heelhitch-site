create table if not exists waitlist_signups (
  id bigserial primary key,
  email text not null,
  bag_type text,
  bag_model text,
  created_at timestamptz not null default now()
);

create table if not exists inquiries (
  id bigserial primary key,
  inquiry_type text not null,
  name text not null,
  email text not null,
  organization text,
  event_date text,
  quantity integer,
  message text,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id bigserial primary key,
  stripe_session_id text not null unique,
  name text,
  email text,
  shipping_name text,
  shipping_line1 text,
  shipping_line2 text,
  shipping_city text,
  shipping_state text,
  shipping_postal_code text,
  shipping_country text,
  quantity integer not null,
  amount_cents integer not null,
  currency text not null default 'usd',
  created_at timestamptz not null default now()
);

create table if not exists custom_requests (
  id bigserial primary key,
  name text not null,
  email text not null,
  phone text,
  quantity integer not null,
  engraving_text text not null,
  color_preference text,
  needed_by date,
  notes text,
  file_name text,
  file_type text,
  file_bytes bytea,
  created_at timestamptz not null default now()
);

create table if not exists contact_requests (
  id bigserial primary key,
  email text not null,
  question text not null,
  source text not null,
  created_at timestamptz not null default now()
);

create table if not exists chat_sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists chat_messages (
  id bigserial primary key,
  session_id text not null references chat_sessions(id),
  role text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists rate_limits (
  bucket text primary key,
  hits integer not null,
  window_start timestamptz not null
);

create index if not exists waitlist_signups_created_at_idx on waitlist_signups (created_at desc);
create index if not exists inquiries_created_at_idx on inquiries (created_at desc);
create index if not exists orders_created_at_idx on orders (created_at desc);
create index if not exists custom_requests_created_at_idx on custom_requests (created_at desc);
create index if not exists contact_requests_created_at_idx on contact_requests (created_at desc);
create index if not exists chat_messages_session_idx on chat_messages (session_id, created_at);
