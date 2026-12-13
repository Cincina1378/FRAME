-- FLAME: username identity, presence heartbeat, and protected account roles.
create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

update public.profiles
set last_seen_at = coalesce(last_seen_at, updated_at, created_at)
where last_seen_at is null;

alter table public.profiles
  add constraint profiles_username_format_check
  check (username ~ '^[a-z0-9_]{3,32}$');

create or replace function public.flame_protect_profile_privileges()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    new.is_founder := old.is_founder;
    new.is_verified := old.is_verified;
    new.is_developer := old.is_developer;
  end if;
  if old.is_founder then
    new.banner_url := old.banner_url;
  end if;
  return new;
end;
$$;

drop trigger if exists flame_protect_profile_privileges on public.profiles;
create trigger flame_protect_profile_privileges
before update on public.profiles
for each row execute function public.flame_protect_profile_privileges();

comment on column public.profiles.last_seen_at is
  'Last visible authenticated FLAME session heartbeat; refreshed while the site is foregrounded.';
comment on function public.flame_protect_profile_privileges() is
  'Prevents client-side role/tick escalation and locks the founder banner; trusted service-role operations may manage roles.';
