-- FLAME integrity, access control, feature enforcement and usage accounting.
alter table public.videos
 add column if not exists content_type text not null default 'video',
 add column if not exists age_rating text not null default 'general',
 add column if not exists scheduled_at timestamptz,
 add column if not exists premiere_at timestamptz,
 add column if not exists allow_comments boolean not null default true,
 add column if not exists allow_downloads boolean not null default false;
alter table public.videos drop constraint if exists videos_content_type_check;
alter table public.videos add constraint videos_content_type_check check(content_type in ('video','short','film'));
alter table public.videos drop constraint if exists videos_age_rating_check;
alter table public.videos add constraint videos_age_rating_check check(age_rating in ('general','13_plus','16_plus','18_plus'));
alter table public.dm_streaks add column if not exists message_count integer not null default 0;
alter table public.dm_streaks add column if not exists active_day_count integer not null default 0;
alter table public.dm_streaks add column if not exists last_message_date date;

create or replace function public.flame_is_blocked(p_a uuid,p_b uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.user_blocks b where (b.blocker_id=p_a and b.blocked_id=p_b) or (b.blocker_id=p_b and b.blocked_id=p_a)) $$;

create or replace function public.flame_is_feature_disabled(p_user_id uuid,p_feature text)
returns boolean language sql stable security definer set search_path=public
as $$ select case p_feature
 when 'messages' then coalesce((select disable_messages from public.family_controls where child_id=p_user_id),false)
 when 'uploads' then coalesce((select disable_uploads from public.family_controls where child_id=p_user_id),false)
 when 'comments' then coalesce((select disable_comments from public.family_controls where child_id=p_user_id),false)
 when 'likes' then coalesce((select disable_likes from public.family_controls where child_id=p_user_id),false)
 else false end $$;

create or replace function public.flame_update_dm_streak()
returns trigger language plpgsql security definer set search_path=public
as $$
declare lo uuid; hi uuid; msg_count integer; day_count integer; last_at timestamptz; last_day date; new_count integer; new_days integer; reset_streak boolean;
begin
 if new.sender_id=new.recipient_id then return new; end if;
 lo:=least(new.sender_id,new.recipient_id); hi:=greatest(new.sender_id,new.recipient_id);
 select message_count,active_day_count,last_message_at,last_message_date into msg_count,day_count,last_at,last_day
 from public.dm_streaks where user_low=lo and user_high=hi;
 reset_streak:=not found or last_at is null or last_at<now()-interval '3 days';
 if reset_streak then new_count:=1;new_days:=1;
 else new_count:=msg_count+1;new_days:=day_count+case when last_day is distinct from current_date then 1 else 0 end;end if;
 insert into public.dm_streaks(user_low,user_high,current_level,consecutive_days,message_count,active_day_count,last_message_at,last_message_date,unlocked_at,updated_at)
 values(lo,hi,case when new_count>=20 and new_days>=2 then 1 else 0 end,new_days,new_count,new_days,now(),current_date,
 case when new_count>=20 and new_days>=2 then now() else null end,now())
 on conflict(user_low,user_high) do update set
 message_count=excluded.message_count,active_day_count=excluded.active_day_count,consecutive_days=excluded.consecutive_days,
 last_message_at=excluded.last_message_at,last_message_date=excluded.last_message_date,
 current_level=case when reset_streak then 0 when excluded.message_count>=20 and excluded.active_day_count>=2 then greatest(public.dm_streaks.current_level,1) else public.dm_streaks.current_level end,
 unlocked_at=case when reset_streak then null else coalesce(public.dm_streaks.unlocked_at,excluded.unlocked_at) end,updated_at=now();
 return new;
end; $$;
drop trigger if exists flame_dm_streak_after_message on public.messages;
create trigger flame_dm_streak_after_message after insert on public.messages for each row execute function public.flame_update_dm_streak();

drop policy if exists "Users send messages as themselves" on public.messages;
drop policy if exists "Messages sender can send" on public.messages;
drop policy if exists "messages sender insert" on public.messages;
drop policy if exists "messages sender insert" on public.messages;
create policy "messages sender insert" on public.messages for insert to authenticated
with check(sender_id=auth.uid() and not public.flame_is_blocked(sender_id,recipient_id) and not public.flame_is_feature_disabled(sender_id,'messages'));

drop policy if exists "Signed-in users write comments" on public.comments;
drop policy if exists "Signed-in users write comments" on public.comments;
create policy "Signed-in users write comments" on public.comments for insert to authenticated
with check(user_id=auth.uid() and not public.flame_is_feature_disabled(user_id,'comments'));
drop policy if exists "Users delete own comments" on public.comments;
drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments" on public.comments for delete to authenticated
using(user_id=auth.uid() or exists(select 1 from public.family_links f where f.child_id=comments.user_id and f.adult_id=auth.uid() and f.status='active'));
drop policy if exists "video likes self insert" on public.video_likes;
drop policy if exists "video likes self insert" on public.video_likes;
create policy "video likes self insert" on public.video_likes for insert to authenticated
with check(user_id=auth.uid() and not public.flame_is_feature_disabled(user_id,'likes'));
drop policy if exists "Owners upload videos" on public.videos;
drop policy if exists "Owners upload videos" on public.videos;
create policy "Owners upload videos" on public.videos for insert to authenticated
with check(owner_id=auth.uid() and not public.flame_is_feature_disabled(owner_id,'uploads'));
drop policy if exists "FLAME users upload own media" on storage.objects;
drop policy if exists "FLAME users upload own media" on storage.objects;
create policy "FLAME users upload own media" on storage.objects for insert to authenticated
with check(bucket_id='flame-media' and (storage.foldername(name))[1]=(select auth.uid())::text and not public.flame_is_feature_disabled(auth.uid(),'uploads'));

drop policy if exists "channel posts public read" on public.channel_posts;
drop policy if exists "channel posts public read" on public.channel_posts;
create policy "channel posts public read" on public.channel_posts for select to anon,authenticated
using(visibility='public' or owner_id=auth.uid() or (visibility='followers' and exists(select 1 from public.subscriptions s where s.channel_id=channel_posts.channel_id and s.subscriber_id=auth.uid())));

create or replace function public.flame_protect_profile_privileges()
returns trigger language plpgsql set search_path=public as $$
begin
 if current_user not in ('postgres','service_role') and coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then
  new.is_founder:=old.is_founder;new.is_verified:=old.is_verified;new.is_developer:=old.is_developer;
 end if;
 if old.is_founder then new.banner_url:=old.banner_url;end if;
 return new;
end; $$;
drop trigger if exists flame_protect_profile_privileges on public.profiles;
create trigger flame_protect_profile_privileges before update on public.profiles for each row execute function public.flame_protect_profile_privileges();
update public.profiles p set is_founder=true,is_verified=true,is_developer=true from public.platform_settings s where s.id=true and s.founder_user_id=p.id;

create or replace function private.flame_registration_gate()
returns trigger language plpgsql security definer set search_path='' as $$
declare founder_id uuid;
begin
 select founder_user_id into founder_id from public.platform_settings where id=true;
 if founder_id is not null and coalesce(new.raw_app_meta_data->>'flame_admin_invite','false')<>'true' then
  raise exception 'FLAME kayıtları yalnızca yönetim davetiyle açılabilir.';
 end if;
 return new;
end; $$;
drop trigger if exists flame_registration_gate on auth.users;
create trigger flame_registration_gate before insert on auth.users for each row execute function private.flame_registration_gate();

create or replace function public.flame_protect_ad_approval()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected')
 and not exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder) then
  raise exception 'Yalnızca FLAME kurucusu reklamları onaylayabilir.';
 end if;
 return new;
end; $$;
drop trigger if exists flame_protect_ad_approval on public.platform_ads;
create trigger flame_protect_ad_approval before update on public.platform_ads for each row execute function public.flame_protect_ad_approval();

create or replace function public.flame_is_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.chat_group_members m where m.group_id=p_group_id and m.user_id=auth.uid()) $$;
create or replace function public.flame_owns_watch_room(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.watch_together_rooms r where r.id=p_room_id and r.owner_id=auth.uid()) $$;
create or replace function public.flame_is_watch_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.watch_together_members m where m.room_id=p_room_id and m.user_id=auth.uid()) $$;

drop policy if exists "group members read own groups" on public.chat_group_members;
drop policy if exists "groups member read" on public.chat_groups;
drop policy if exists "group messages member read" on public.chat_group_messages;
drop policy if exists "group messages member send" on public.chat_group_messages;
drop policy if exists "group members read own groups" on public.chat_group_members;
create policy "group members read own groups" on public.chat_group_members for select to authenticated using(user_id=auth.uid() or public.flame_is_group_member(group_id));
drop policy if exists "groups member read" on public.chat_groups;
create policy "groups member read" on public.chat_groups for select to authenticated using(owner_id=auth.uid() or public.flame_is_group_member(id));
drop policy if exists "group messages member read" on public.chat_group_messages;
create policy "group messages member read" on public.chat_group_messages for select to authenticated using(public.flame_is_group_member(group_id));
drop policy if exists "group messages member send" on public.chat_group_messages;
create policy "group messages member send" on public.chat_group_messages for insert to authenticated with check(sender_id=auth.uid() and public.flame_is_group_member(group_id));

drop policy if exists "watch rooms members" on public.watch_together_rooms;
drop policy if exists "watch room members" on public.watch_together_members;
drop policy if exists "watch rooms members" on public.watch_together_rooms;
create policy "watch rooms members" on public.watch_together_rooms for select to authenticated using(owner_id=auth.uid() or public.flame_is_watch_room_member(id));
drop policy if exists "watch room members" on public.watch_together_members;
create policy "watch room members" on public.watch_together_members for select to authenticated using(user_id=auth.uid() or public.flame_owns_watch_room(room_id));

drop policy if exists "family adult invite" on public.family_links;
drop policy if exists "family child creates pending link" on public.family_links;
create policy "family child creates pending link" on public.family_links for insert to authenticated with check(child_id=auth.uid() and status='pending');
create or replace function public.flame_guard_family_activation()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.status='active' and current_user not in ('postgres','service_role') and coalesce(current_setting('request.jwt.claim.role',true),'')<>'service_role' then
  raise exception 'Aile bağlantısı yalnızca doğrulama koduyla etkinleştirilebilir.';
 end if;
 return new;
end; $$;
drop trigger if exists flame_guard_family_activation on public.family_links;
create trigger flame_guard_family_activation before update on public.family_links for each row execute function public.flame_guard_family_activation();
drop policy if exists "family controls adult manage" on public.family_controls;
create policy "family controls adult manage" on public.family_controls for all to authenticated
using(exists(select 1 from public.family_links f where f.child_id=child_id and f.adult_id=auth.uid() and f.status='active'))
with check(exists(select 1 from public.family_links f where f.child_id=child_id and f.adult_id=auth.uid() and f.status='active'));
drop policy if exists "family time request adult decide" on public.family_time_requests;
create policy "family time request adult decide" on public.family_time_requests for update to authenticated
using(exists(select 1 from public.family_links f where f.child_id=child_id and f.adult_id=auth.uid() and f.status='active'))
with check(exists(select 1 from public.family_links f where f.child_id=child_id and f.adult_id=auth.uid() and f.status='active'));
drop policy if exists "family invite child read" on public.family_invites;
create policy "family invite child read" on public.family_invites for select to authenticated using(child_id=auth.uid() or adult_id=auth.uid());
drop policy if exists "family invite child create" on public.family_invites;
create policy "family invite child create" on public.family_invites for insert to authenticated with check(child_id=auth.uid());

drop policy if exists "email outbox recipient read" on public.email_outbox;
create policy "email outbox recipient read" on public.email_outbox for select to authenticated using(recipient_id=auth.uid());
drop policy if exists "ads owner update" on public.platform_ads;
create policy "ads owner update" on public.platform_ads for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists "ad events self insert" on public.ad_events;
create policy "ad events self insert" on public.ad_events for insert to authenticated with check(user_id=auth.uid() or user_id is null);
drop policy if exists "roles founder manage" on public.platform_roles;
create policy "roles founder manage" on public.platform_roles for all to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder)) with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder));
drop policy if exists "moderation actions authorized insert" on public.moderation_actions;
create policy "moderation actions authorized insert" on public.moderation_actions for insert to authenticated
with check(moderator_id=auth.uid() and (exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder) or exists(select 1 from public.platform_roles r where r.user_id=auth.uid() and r.role_key in ('candidate_moderator','senior_moderator','developer','channel_moderator'))));

drop policy if exists "video owner manage chapters" on public.video_chapters;
create policy "video owner manage chapters" on public.video_chapters for all to authenticated
using(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()))
with check(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()));
drop policy if exists "video owner manage captions" on public.video_captions;
create policy "video owner manage captions" on public.video_captions for all to authenticated
using(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()))
with check(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()));
drop policy if exists "video owner manage dubs" on public.video_dubs;
create policy "video owner manage dubs" on public.video_dubs for all to authenticated
using(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()))
with check(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()));
drop policy if exists "video owner manage polls" on public.video_polls;
create policy "video owner manage polls" on public.video_polls for all to authenticated
using(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()))
with check(exists(select 1 from public.videos v where v.id=video_id and v.owner_id=auth.uid()));
drop policy if exists "poll owner manage options" on public.video_poll_options;
create policy "poll owner manage options" on public.video_poll_options for all to authenticated
using(exists(select 1 from public.video_polls p join public.videos v on v.id=p.video_id where p.id=poll_id and v.owner_id=auth.uid()))
with check(exists(select 1 from public.video_polls p join public.videos v on v.id=p.video_id where p.id=poll_id and v.owner_id=auth.uid()));

create or replace function public.flame_increment_family_usage(p_seconds integer)
returns integer language plpgsql security definer set search_path=public as $$
declare total_seconds integer;
begin
 if auth.uid() is null then raise exception 'Oturum gerekli.';end if;
 if p_seconds is null or p_seconds<1 or p_seconds>120 then raise exception 'Süre değeri geçersiz.';end if;
 insert into public.family_usage_daily(child_id,usage_date,active_seconds,updated_at) values(auth.uid(),current_date,p_seconds,now())
 on conflict(child_id,usage_date) do update set active_seconds=public.family_usage_daily.active_seconds+excluded.active_seconds,updated_at=now()
 returning active_seconds into total_seconds;
 return total_seconds;
end; $$;
grant execute on function public.flame_increment_family_usage(integer) to authenticated;

create or replace function public.flame_increment_recap_event(p_event_type text,p_entity_id uuid default null,p_metric_value integer default 1)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Oturum gerekli.';end if;
 if p_event_type not in ('view','watch_time','comment','like','subscription','short_view','live_view','share','post') then raise exception 'Geçersiz etkinlik.';end if;
 if now()<timestamptz '2027-01-01 00:00:00+00' or now()>=timestamptz '2028-01-01 00:00:00+00' then return;end if;
 insert into public.recap_events(user_id,event_type,entity_id,metric_value) values(auth.uid(),p_event_type,p_entity_id,greatest(0,least(coalesce(p_metric_value,1),86400)));
end; $$;
grant execute on function public.flame_increment_recap_event(text,uuid,integer) to authenticated;

create or replace function public.flame_guard_recap_event()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.user_id<>auth.uid() then raise exception 'Yalnızca kendi yıllık özet etkinliğini kaydedebilirsin.';end if;
 new.occurred_at:=now();
 if new.occurred_at<timestamptz '2027-01-01 00:00:00+00' or new.occurred_at>=timestamptz '2028-01-01 00:00:00+00' then raise exception 'FLAME 2027 özeti 1 Ocak 2027 tarihinde başlar.';end if;
 return new;
end; $$;
drop trigger if exists flame_guard_recap_event on public.recap_events;
create trigger flame_guard_recap_event before insert on public.recap_events for each row execute function public.flame_guard_recap_event();
