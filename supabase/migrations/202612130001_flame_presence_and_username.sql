-- FLAME: username uniqueness and visible-session heartbeat.
create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

update public.profiles
set last_seen_at = coalesce(last_seen_at, updated_at, created_at)
where last_seen_at is null;

comment on column public.profiles.last_seen_at is
  'Last visible authenticated FLAME session heartbeat; refreshed while the site is foregrounded.';
