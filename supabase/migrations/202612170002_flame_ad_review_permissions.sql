drop policy if exists "ad events self insert" on public.ad_events;

drop policy if exists "ads founder review read" on public.platform_ads;
create policy "ads founder review read"
  on public.platform_ads
  for select
  to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_founder = true
  ));

drop policy if exists "ads founder review update" on public.platform_ads;
create policy "ads founder review update"
  on public.platform_ads
  for update
  to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_founder = true
  ))
  with check (status in ('pending','approved','rejected','paused') and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_founder = true
  ));

grant update on public.platform_ads to authenticated;
