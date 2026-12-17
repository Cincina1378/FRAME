drop policy if exists "ads owner create" on public.platform_ads;
create policy "ads owner create"
  on public.platform_ads
  for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.age_band = '18_plus'
        and p.adult_verified_at is not null
    )
  );
