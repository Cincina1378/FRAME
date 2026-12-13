-- FLAME public media storage with per-user write isolation.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flame-media','flame-media',true,52428800,array['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public=true,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "FLAME media public read" on storage.objects;
create policy "FLAME media public read"
on storage.objects for select
to anon, authenticated
using (bucket_id='flame-media');

drop policy if exists "FLAME users upload own media" on storage.objects;
create policy "FLAME users upload own media"
on storage.objects for insert
to authenticated
with check (bucket_id='flame-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "FLAME users update own media" on storage.objects;
create policy "FLAME users update own media"
on storage.objects for update
to authenticated
using (bucket_id='flame-media' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='flame-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "FLAME users delete own media" on storage.objects;
create policy "FLAME users delete own media"
on storage.objects for delete
to authenticated
using (bucket_id='flame-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
