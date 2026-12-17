alter table public.videos
  add column if not exists is_paid_promotion boolean not null default false;

alter table public.platform_ads
  add column if not exists media_type text not null default 'video',
  add column if not exists duration_seconds integer not null default 15;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'platform_ads_media_type_check'
      and conrelid = 'public.platform_ads'::regclass
  ) then
    alter table public.platform_ads
      add constraint platform_ads_media_type_check
      check (media_type in ('video','image'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'platform_ads_duration_seconds_check'
      and conrelid = 'public.platform_ads'::regclass
  ) then
    alter table public.platform_ads
      add constraint platform_ads_duration_seconds_check
      check (duration_seconds between 5 and 60);
  end if;
end $$;

drop policy if exists "ad events insert own approved" on public.ad_events;
create policy "ad events insert own approved"
  on public.ad_events
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.platform_ads a
      where a.id = ad_events.ad_id and a.status = 'approved'
    )
  );

grant select on public.platform_ads to anon, authenticated;
grant insert on public.ad_events to authenticated;
