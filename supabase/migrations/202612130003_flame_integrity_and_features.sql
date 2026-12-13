-- FLAME integrity, content metadata, DM streaks, verification and moderation.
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

create or replace function public.flame_update_dm_streak()
returns trigger language plpgsql security definer set search_path=public as $$
declare lo uuid; hi uuid; msg_count integer; day_count integer; last_at timestamptz; last_day date; new_count integer; new_days integer;
begin
 if new.sender_id=new.recipient_id then return new; end if;
 lo:=least(new.sender_id,new.recipient_id); hi:=greatest(new.sender_id,new.recipient_id);
 select message_count,active_day_count,last_message_at,last_message_date into msg_count,day_count,last_at,last_day
 from public.dm_streaks where user_low=lo and user_high=hi;
 if not found or last_at is null or last_at<now()-interval '3 days' then new_count:=1; new_days:=1;
 else new_count:=msg_count+1; new_days:=day_count+case when last_day is distinct from current_date then 1 else 0 end; end if;
 insert into public.dm_streaks(user_low,user_high,current_level,consecutive_days,message_count,active_day_count,last_message_at,last_message_date,unlocked_at,updated_at)
 values(lo,hi,case when new_count>=20 and new_days>=2 then 1 else 0 end,new_days,new_count,new_days,now(),current_date,
 case when new_count>=20 and new_days>=2 then now() else null end,now())
 on conflict(user_low,user_high) do update set message_count=excluded.message_count,active_day_count=excluded.active_day_count,
 consecutive_days=excluded.consecutive_days,last_message_at=excluded.last_message_at,last_message_date=excluded.last_message_date,
 current_level=case when excluded.message_count>=20 and excluded.active_day_count>=2 then greatest(public.dm_streaks.current_level,1) else public.dm_streaks.current_level end,
 unlocked_at=coalesce(public.dm_streaks.unlocked_at,excluded.unlocked_at),updated_at=now();
 return new;
end; $$;
drop trigger if exists flame_dm_streak_after_message on public.messages;
create trigger flame_dm_streak_after_message after insert on public.messages for each row execute function public.flame_update_dm_streak();

drop policy if exists "Messages sender can send" on public.messages;
drop policy if exists "messages sender insert" on public.messages;
create policy "messages sender insert" on public.messages for insert to authenticated
with check(sender_id=auth.uid() and not exists(select 1 from public.user_blocks b where (b.blocker_id=sender_id and b.blocked_id=recipient_id) or (b.blocker_id=recipient_id and b.blocked_id=sender_id)));

drop policy if exists "channel posts public read" on public.channel_posts;
create policy "channel posts public read" on public.channel_posts for select to anon,authenticated
using(visibility='public' or owner_id=auth.uid() or (visibility='followers' and exists(select 1 from public.subscriptions s where s.channel_id=channel_posts.channel_id and s.subscriber_id=auth.uid())));

create or replace function public.flame_guard_recap_event()
returns trigger language plpgsql set search_path=public as $$
begin
 if new.user_id<>auth.uid() then raise exception 'Yalnızca kendi yıllık özet etkinliğini kaydedebilirsin.'; end if;
 new.occurred_at:=now();
 if new.occurred_at<timestamptz '2027-01-01 00:00:00+00' or new.occurred_at>=timestamptz '2028-01-01 00:00:00+00' then
 raise exception 'FLAME 2027 özeti 1 Ocak 2027 tarihinde başlar.'; end if;
 return new;
end; $$;
drop trigger if exists flame_guard_recap_event on public.recap_events;
create trigger flame_guard_recap_event before insert on public.recap_events for each row execute function public.flame_guard_recap_event();

alter table public.platform_settings add column if not exists sender_email text not null default 'flameflamee1@gmail.com';
alter table public.platform_settings add column if not exists registration_open boolean not null default false;
update public.platform_settings set sender_email='flameflamee1@gmail.com',registration_open=false where id=true;

create table if not exists public.verification_requests(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 method text not null check(method in ('flame_followers','youtube')),youtube_channel_url text,claimed_subscribers integer,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),created_at timestamptz not null default now(),
 reviewed_by uuid references auth.users(id),reviewed_at timestamptz);
alter table public.verification_requests enable row level security;
create policy "verification own read" on public.verification_requests for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder));
create policy "verification own insert" on public.verification_requests for insert to authenticated with check(user_id=auth.uid());
create policy "verification founder review" on public.verification_requests for update to authenticated using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder)) with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_founder));

create table if not exists public.channel_moderators(
 channel_id uuid not null references public.channels(id) on delete cascade,user_id uuid not null references auth.users(id) on delete cascade,
 permissions jsonb not null default '{"manage_comments":true,"manage_live_chat":true}'::jsonb check(jsonb_typeof(permissions)='object'),
 assigned_by uuid not null references auth.users(id),created_at timestamptz not null default now(),primary key(channel_id,user_id));
alter table public.channel_moderators enable row level security;
create policy "channel moderators self or owner read" on public.channel_moderators for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.channels c where c.id=channel_id and c.owner_id=auth.uid()));
create policy "channel owner manages moderators" on public.channel_moderators for all to authenticated using(exists(select 1 from public.channels c where c.id=channel_id and c.owner_id=auth.uid())) with check(exists(select 1 from public.channels c where c.id=channel_id and c.owner_id=auth.uid()));
