-- Keep security-definer helpers outside the exposed public API schema.
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
grant usage on schema private to authenticated;

create or replace function private.flame_is_blocked(p_a uuid,p_b uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.user_blocks b where (b.blocker_id=p_a and b.blocked_id=p_b) or (b.blocker_id=p_b and b.blocked_id=p_a)) $$;
create or replace function private.flame_is_feature_disabled(p_user_id uuid,p_feature text)
returns boolean language sql stable security definer set search_path=public
as $$ select case p_feature when 'messages' then coalesce((select disable_messages from public.family_controls where child_id=p_user_id),false) when 'uploads' then coalesce((select disable_uploads from public.family_controls where child_id=p_user_id),false) when 'comments' then coalesce((select disable_comments from public.family_controls where child_id=p_user_id),false) when 'likes' then coalesce((select disable_likes from public.family_controls where child_id=p_user_id),false) else false end $$;
create or replace function private.flame_is_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.chat_group_members m where m.group_id=p_group_id and m.user_id=auth.uid()) $$;
create or replace function private.flame_owns_watch_room(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.watch_together_rooms r where r.id=p_room_id and r.owner_id=auth.uid()) $$;
create or replace function private.flame_is_watch_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.watch_together_members m where m.room_id=p_room_id and m.user_id=auth.uid()) $$;
grant execute on function private.flame_is_blocked(uuid,uuid) to authenticated;
grant execute on function private.flame_is_feature_disabled(uuid,text) to authenticated;
grant execute on function private.flame_is_group_member(uuid) to authenticated;
grant execute on function private.flame_owns_watch_room(uuid) to authenticated;
grant execute on function private.flame_is_watch_room_member(uuid) to authenticated;

drop policy if exists "messages sender insert" on public.messages;
create policy "messages sender insert" on public.messages for insert to authenticated with check(sender_id=auth.uid() and not private.flame_is_blocked(sender_id,recipient_id) and not private.flame_is_feature_disabled(sender_id,'messages'));
drop policy if exists "Signed-in users write comments" on public.comments;
create policy "Signed-in users write comments" on public.comments for insert to authenticated with check(user_id=auth.uid() and not private.flame_is_feature_disabled(user_id,'comments'));
drop policy if exists "video likes self insert" on public.video_likes;
create policy "video likes self insert" on public.video_likes for insert to authenticated with check(user_id=auth.uid() and not private.flame_is_feature_disabled(user_id,'likes'));
drop policy if exists "Owners upload videos" on public.videos;
create policy "Owners upload videos" on public.videos for insert to authenticated with check(owner_id=auth.uid() and not private.flame_is_feature_disabled(owner_id,'uploads'));
drop policy if exists "FLAME users upload own media" on storage.objects;
create policy "FLAME users upload own media" on storage.objects for insert to authenticated with check(bucket_id='flame-media' and (storage.foldername(name))[1]=(select auth.uid())::text and not private.flame_is_feature_disabled(auth.uid(),'uploads'));

drop policy if exists "group members read own groups" on public.chat_group_members;
drop policy if exists "groups member read" on public.chat_groups;
drop policy if exists "group messages member read" on public.chat_group_messages;
drop policy if exists "group messages member send" on public.chat_group_messages;
create policy "group members read own groups" on public.chat_group_members for select to authenticated using(user_id=auth.uid() or private.flame_is_group_member(group_id));
create policy "groups member read" on public.chat_groups for select to authenticated using(owner_id=auth.uid() or private.flame_is_group_member(id));
create policy "group messages member read" on public.chat_group_messages for select to authenticated using(private.flame_is_group_member(group_id));
create policy "group messages member send" on public.chat_group_messages for insert to authenticated with check(sender_id=auth.uid() and private.flame_is_group_member(group_id));
drop policy if exists "watch rooms members" on public.watch_together_rooms;
drop policy if exists "watch room members" on public.watch_together_members;
create policy "watch rooms members" on public.watch_together_rooms for select to authenticated using(owner_id=auth.uid() or private.flame_is_watch_room_member(id));
create policy "watch room members" on public.watch_together_members for select to authenticated using(user_id=auth.uid() or private.flame_owns_watch_room(room_id));

create or replace function private.flame_increment_family_usage(p_seconds integer)
returns integer language plpgsql security definer set search_path=public as $$
declare total_seconds integer;
begin
 if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
 if p_seconds is null or p_seconds<1 or p_seconds>120 then raise exception 'Süre değeri geçersiz.'; end if;
 insert into public.family_usage_daily(child_id,usage_date,active_seconds,updated_at) values(auth.uid(),current_date,p_seconds,now())
 on conflict(child_id,usage_date) do update set active_seconds=public.family_usage_daily.active_seconds+excluded.active_seconds,updated_at=now()
 returning active_seconds into total_seconds;
 return total_seconds;
end; $$;
revoke all on function public.flame_increment_family_usage(integer) from public,anon,authenticated;
create or replace function public.flame_increment_family_usage(p_seconds integer)
returns integer language sql security invoker set search_path=public as $$ select private.flame_increment_family_usage(p_seconds) $$;
grant execute on function private.flame_increment_family_usage(integer) to authenticated;
grant execute on function public.flame_increment_family_usage(integer) to authenticated;

create or replace function private.flame_increment_recap_event(p_event_type text,p_entity_id uuid default null,p_metric_value integer default 1)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Oturum gerekli.'; end if;
 if p_event_type not in ('view','watch_time','comment','like','subscription','short_view','live_view','share','post') then raise exception 'Geçersiz etkinlik.'; end if;
 if now()<timestamptz '2027-01-01 00:00:00+00' or now()>=timestamptz '2028-01-01 00:00:00+00' then return; end if;
 insert into public.recap_events(user_id,event_type,entity_id,metric_value) values(auth.uid(),p_event_type,p_entity_id,greatest(0,least(coalesce(p_metric_value,1),86400)));
end; $$;
revoke all on function public.flame_increment_recap_event(text,uuid,integer) from public,anon,authenticated;
create or replace function public.flame_increment_recap_event(p_event_type text,p_entity_id uuid default null,p_metric_value integer default 1)
returns void language sql security invoker set search_path=public as $$ select private.flame_increment_recap_event(p_event_type,p_entity_id,p_metric_value) $$;
grant execute on function private.flame_increment_recap_event(text,uuid,integer) to authenticated;
grant execute on function public.flame_increment_recap_event(text,uuid,integer) to authenticated;

create or replace function private.flame_update_dm_streak()
returns trigger language plpgsql security definer set search_path=public as $$
declare lo uuid;hi uuid;msg_count integer;day_count integer;last_at timestamptz;last_day date;new_count integer;new_days integer;reset_streak boolean;
begin
 if new.sender_id=new.recipient_id then return new;end if;
 lo:=least(new.sender_id,new.recipient_id);hi:=greatest(new.sender_id,new.recipient_id);
 select message_count,active_day_count,last_message_at,last_message_date into msg_count,day_count,last_at,last_day from public.dm_streaks where user_low=lo and user_high=hi;
 reset_streak:=not found or last_at is null or last_at<now()-interval '3 days';
 if reset_streak then new_count:=1;new_days:=1;else new_count:=msg_count+1;new_days:=day_count+case when last_day is distinct from current_date then 1 else 0 end;end if;
 insert into public.dm_streaks(user_low,user_high,current_level,consecutive_days,message_count,active_day_count,last_message_at,last_message_date,unlocked_at,updated_at)
 values(lo,hi,case when new_count>=20 and new_days>=2 then 1 else 0 end,new_days,new_count,new_days,now(),current_date,case when new_count>=20 and new_days>=2 then now() else null end,now())
 on conflict(user_low,user_high) do update set message_count=excluded.message_count,active_day_count=excluded.active_day_count,consecutive_days=excluded.consecutive_days,last_message_at=excluded.last_message_at,last_message_date=excluded.last_message_date,current_level=case when reset_streak then 0 when excluded.message_count>=20 and excluded.active_day_count>=2 then greatest(public.dm_streaks.current_level,1) else public.dm_streaks.current_level end,unlocked_at=case when reset_streak then null else coalesce(public.dm_streaks.unlocked_at,excluded.unlocked_at) end,updated_at=now();
 return new;
end; $$;
drop trigger if exists flame_dm_streak_after_message on public.messages;
create trigger flame_dm_streak_after_message after insert on public.messages for each row execute function private.flame_update_dm_streak();

create or replace function private.flame_protect_ad_approval()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status is distinct from old.status and new.status in ('approved','rejected') and not exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder) then raise exception 'Yalnızca FLAME kurucusu reklamları onaylayabilir.'; end if;
 return new;
end; $$;
drop trigger if exists flame_protect_ad_approval on public.platform_ads;
create trigger flame_protect_ad_approval before update on public.platform_ads for each row execute function private.flame_protect_ad_approval();

revoke all on function public.flame_is_blocked(uuid,uuid) from public,anon,authenticated;
revoke all on function public.flame_is_feature_disabled(uuid,text) from public,anon,authenticated;
revoke all on function public.flame_is_group_member(uuid) from public,anon,authenticated;
revoke all on function public.flame_owns_watch_room(uuid) from public,anon,authenticated;
revoke all on function public.flame_is_watch_room_member(uuid) from public,anon,authenticated;
revoke all on function public.flame_protect_ad_approval() from public,anon,authenticated;
revoke all on function public.flame_update_dm_streak() from public,anon,authenticated;

drop policy if exists "developer credentials server only" on public.developer_panel_credentials;
create policy "developer credentials server only" on public.developer_panel_credentials for all to anon,authenticated using(false) with check(false);
