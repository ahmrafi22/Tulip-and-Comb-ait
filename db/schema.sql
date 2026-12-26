-- Tulip & Comb queue. Safe to run more than once: npm run db:setup

create table if not exists sessions (
  id                   uuid primary key,
  is_current           boolean     not null default true,
  -- Goes up by one on every change. A write only succeeds if it still matches,
  -- so two people pressing a button together can never both win.
  version              integer     not null default 1,
  started_at           timestamptz not null,
  last_activity_at     timestamptz not null,
  touched              boolean     not null default false,
  staff_count          smallint    not null default 1  check (staff_count between 1 and 6),
  minutes_per_customer smallint    not null default 15 check (minutes_per_customer between 5 and 90),
  booking_limit        smallint    not null default 2  check (booking_limit between 1 and 4),
  booking_streak       smallint    not null default 0,
  next_walk_in         integer     not null default 1,
  next_appointment     integer     not null default 1
);
create unique index if not exists one_current_session on sessions (is_current) where is_current;

create table if not exists customers (
  id                 uuid primary key,
  session_id         uuid not null references sessions (id) on delete cascade,
  token              text not null,
  name               text not null check (char_length(name) between 1 and 40),
  type               text not null check (type in ('walk_in', 'appointment')),
  scheduled_at       timestamptz,
  arrived_at         timestamptz,
  status             text not null check (status in ('booked', 'waiting', 'serving', 'done', 'no_show')),
  chair              smallint,
  called_at          timestamptz,
  finished_at        timestamptz,
  out_of_turn_reason text,
  unique (session_id, token),
  check ((type = 'appointment') = (scheduled_at is not null)),
  check (status <> 'serving' or (chair is not null and called_at is not null))
);
-- How long this visit should take. Null means the usual time from Settings.
alter table customers add column if not exists minutes smallint check (minutes between 5 and 180);
create unique index if not exists one_customer_per_chair on customers (session_id, chair) where status = 'serving';
create index if not exists active_customers on customers (session_id) where status in ('booked', 'waiting', 'serving');
