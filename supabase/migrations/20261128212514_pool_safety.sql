-- Pool discovery safety only. Shared team workspaces are deliberately unchanged.
create table public.pool_moderation_settings (
  id boolean primary key default true check (id),
  reporting_enabled boolean not null default false
);
insert into public.pool_moderation_settings(id) values (true);
alter table public.pool_moderation_settings enable row level security;
revoke all on public.pool_moderation_settings from public, anon, authenticated;
grant select on public.pool_moderation_settings to authenticated;
grant select, update on public.pool_moderation_settings to service_role;
create policy pool_moderation_settings_read on public.pool_moderation_settings for select to authenticated using (true);

create table public.pool_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index pool_blocks_reverse on public.pool_blocks(blocked_id, blocker_id);
alter table public.pool_blocks enable row level security;
revoke all on public.pool_blocks from public, anon, authenticated;
grant select, delete on public.pool_blocks to authenticated;
grant insert (blocker_id, blocked_id, label) on public.pool_blocks to authenticated;
grant select, delete on public.pool_blocks to service_role;
create policy pool_blocks_read_own on public.pool_blocks for select to authenticated using ((select auth.uid()) = blocker_id);
create policy pool_blocks_delete_own on public.pool_blocks for delete to authenticated using ((select auth.uid()) = blocker_id);

-- This narrowly scoped helper lives outside the exposed API schema. It checks
-- the current caller only and returns a boolean, not another user's block list.
create schema pool_safety_private;
revoke all on schema pool_safety_private from public, anon, authenticated;
grant usage on schema pool_safety_private to authenticated;
create function pool_safety_private.card_visible(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false') = 'false'
    and not exists (select 1 from public.pool_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = target)
         or (b.blocked_id = auth.uid() and b.blocker_id = target));
$$;
revoke all on function pool_safety_private.card_visible(uuid) from public, anon, authenticated;
grant execute on function pool_safety_private.card_visible(uuid) to authenticated;
-- Restrictive policy composes with existing authenticated read policy, without
-- relaxing the previous safe-column grants or ownership write policies.
create policy pool_cards_respect_blocks on public.pool_profiles as restrictive
  for select to authenticated using (pool_safety_private.card_visible(user_id));
create policy pool_blocks_insert_own on public.pool_blocks for insert to authenticated with check (
  (select auth.uid()) = blocker_id and blocker_id <> blocked_id
  and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false'
  and exists (select 1 from public.pool_profiles p where p.user_id = blocked_id)
);

create table public.pool_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete restrict,
  target_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (reason in ('harassment','scam','inappropriate_content','unsafe_contact','impersonation','other')),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reporter_id <> target_id)
);
create unique index pool_reports_one_open_pair on public.pool_reports(reporter_id,target_id) where status in ('open','reviewing');
create index pool_reports_queue on public.pool_reports(status,created_at);
create index pool_reports_target on public.pool_reports(target_id);
alter table public.pool_reports enable row level security;
revoke all on public.pool_reports from public, anon, authenticated;
grant select (id,reporter_id,target_id,reason,status,created_at,updated_at) on public.pool_reports to authenticated;
grant insert (reporter_id,target_id,reason) on public.pool_reports to authenticated;
grant select, update (status) on public.pool_reports to service_role;
create policy pool_reports_read_own on public.pool_reports for select to authenticated using ((select auth.uid()) = reporter_id);
create policy pool_reports_submit_own on public.pool_reports for insert to authenticated with check (
  (select auth.uid()) = reporter_id and reporter_id <> target_id and status = 'open'
  and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false'
  and exists (select 1 from public.pool_moderation_settings where id and reporting_enabled)
  and exists (select 1 from public.pool_profiles p where p.user_id = target_id)
);
create trigger pool_reports_updated_at before update on public.pool_reports for each row execute function public.set_updated_at();

-- An atomic per-actor UTC-day counter, not a client-only throttle. The counter
-- rolls back if the report insert fails RLS/constraints. Only one row per actor.
create table pool_safety_private.report_rate (
  reporter_id uuid primary key references auth.users(id) on delete cascade,
  day_utc date not null,
  used integer not null check (used between 1 and 10)
);
alter table pool_safety_private.report_rate enable row level security;
revoke all on pool_safety_private.report_rate from public, anon, authenticated;
create function pool_safety_private.guard_report_rate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  today date := (pg_catalog.clock_timestamp() at time zone 'UTC')::date;
  admitted integer;
begin
  if auth.uid() is null or new.reporter_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'Invalid report actor';
  end if;
  insert into pool_safety_private.report_rate as counter(reporter_id,day_utc,used)
    values (new.reporter_id,today,1)
    on conflict (reporter_id) do update set
      day_utc = excluded.day_utc,
      used = case when counter.day_utc < excluded.day_utc then 1 else counter.used + 1 end
    where counter.day_utc < excluded.day_utc or (counter.day_utc = excluded.day_utc and counter.used < 10)
    returning used into admitted;
  if admitted is null then
    raise exception using errcode = 'P0001', message = 'POOL_REPORT_DAILY_LIMIT';
  end if;
  return new;
end;
$$;
revoke all on function pool_safety_private.guard_report_rate() from public, anon, authenticated;
create trigger pool_reports_rate_guard before insert on public.pool_reports for each row execute function pool_safety_private.guard_report_rate();
