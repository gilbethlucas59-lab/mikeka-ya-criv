-- Visitor analytics: pseudonymous visitor IDs only; never store raw IP addresses.
create table if not exists public.visitor_analytics_events (
  id bigint generated always as identity primary key,
  visitor_hash text not null,
  page_path text not null,
  traffic_source text not null default 'Direct',
  device_type text not null default 'Unknown',
  created_at timestamptz not null default now(),
  constraint visitor_analytics_path_length check (char_length(page_path) between 1 and 181),
  constraint visitor_analytics_device_type check (device_type in ('Mobile', 'Desktop', 'Tablet', 'Unknown'))
);

create index if not exists visitor_analytics_created_at_idx
  on public.visitor_analytics_events (created_at desc);
create index if not exists visitor_analytics_visitor_created_idx
  on public.visitor_analytics_events (visitor_hash, created_at desc);
create index if not exists visitor_analytics_path_created_idx
  on public.visitor_analytics_events (page_path, created_at desc);

alter table public.visitor_analytics_events enable row level security;
alter table public.visitor_analytics_events force row level security;

revoke all on public.visitor_analytics_events from anon, authenticated, public;
grant all on public.visitor_analytics_events to service_role;
grant usage, select on sequence public.visitor_analytics_events_id_seq to service_role;
