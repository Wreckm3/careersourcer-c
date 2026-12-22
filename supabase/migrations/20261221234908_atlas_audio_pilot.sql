-- Independent opt-in speech pilot. No credits, Luna budgets or existing balances are modified.
-- Disabled and unfunded until the founder approves current pricing, retention and limits.
create table public.atlas_audio_pilot_controls (
  id integer primary key check (id = 1),
  enabled boolean not null default false,
  verified_until timestamptz,
  pricing_source text,
  rate_micro_kes_per_second bigint not null default 0 check (rate_micro_kes_per_second between 0 and 1000000),
  global_daily_budget_micro_kes bigint not null default 0 check (global_daily_budget_micro_kes between 0 and 50000000),
  user_daily_budget_micro_kes bigint not null default 0 check (user_daily_budget_micro_kes between 0 and 5000000),
  lifetime_budget_micro_kes bigint not null default 0 check (lifetime_budget_micro_kes between 0 and 1000000000)
);
insert into public.atlas_audio_pilot_controls (id) values (1);
alter table public.atlas_audio_pilot_controls enable row level security;
revoke all on public.atlas_audio_pilot_controls from public, anon, authenticated;
grant select, update on public.atlas_audio_pilot_controls to service_role;

-- No recording, transcript, provider response, file name, or secret is retained by this ledger.
create table public.atlas_audio_pilot_reservations (
  request_id uuid primary key,
  user_id uuid not null,
  utc_day date not null,
  reserved_at timestamptz not null default now(),
  seconds integer not null check (seconds between 1 and 120),
  reserved_micro_kes bigint not null check (reserved_micro_kes > 0)
);
create index atlas_audio_pilot_reservations_day_user on public.atlas_audio_pilot_reservations (utc_day, user_id);
alter table public.atlas_audio_pilot_reservations enable row level security;
revoke all on public.atlas_audio_pilot_reservations from public, anon, authenticated;
grant select, insert on public.atlas_audio_pilot_reservations to service_role;

-- Invoker, service-role only. The control row serializes reservations across all accounts.
-- Charge the rounded-up duration at a conservative verified rate before the one provider attempt.
-- Never automatically refund ambiguous or failed calls; no retry can dispatch twice on the same id.
create function public.reserve_atlas_audio_pilot(p_user_id uuid, p_request_id uuid, p_seconds integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.atlas_audio_pilot_controls%rowtype;
  today date := (now() at time zone 'UTC')::date;
  charge bigint;
  total_reserved bigint;
  today_reserved bigint;
  learner_reserved bigint;
  today_count bigint;
  learner_count bigint;
begin
  if p_user_id is null or p_request_id is null or p_seconds is null or p_seconds not between 1 and 120 then
    return false;
  end if;
  select * into c from public.atlas_audio_pilot_controls where id = 1 for update;
  if not found or not c.enabled or c.verified_until is null or c.verified_until <= now()
      or c.verified_until > now() + interval '7 days'
      or c.pricing_source is distinct from 'https://developers.openai.com/api/docs/models/gpt-transcribe'
      or c.rate_micro_kes_per_second < 22500
      or c.global_daily_budget_micro_kes <= 0 or c.user_daily_budget_micro_kes <= 0
      or c.lifetime_budget_micro_kes <= 0 then
    return false;
  end if;
  -- Existing emergency stop is still mandatory (also fail closed if the row is absent).
  if not exists (select 1 from public.atlas_financial_controls where id = 1 and emergency_shutdown = false) then
    return false;
  end if;
  if exists (select 1 from public.atlas_audio_pilot_reservations where request_id = p_request_id) then
    return false;
  end if;
  charge := p_seconds * c.rate_micro_kes_per_second;
  select coalesce(sum(reserved_micro_kes),0) into total_reserved from public.atlas_audio_pilot_reservations;
  select coalesce(sum(reserved_micro_kes),0), count(*) into today_reserved, today_count
    from public.atlas_audio_pilot_reservations where utc_day = today;
  select coalesce(sum(reserved_micro_kes),0), count(*) into learner_reserved, learner_count
    from public.atlas_audio_pilot_reservations where utc_day = today and user_id = p_user_id;
  if total_reserved + charge > c.lifetime_budget_micro_kes
      or today_reserved + charge > c.global_daily_budget_micro_kes
      or learner_reserved + charge > c.user_daily_budget_micro_kes
      or today_count >= 50 or learner_count >= 5 then
    return false;
  end if;
  insert into public.atlas_audio_pilot_reservations (request_id, user_id, utc_day, seconds, reserved_micro_kes)
  values (p_request_id, p_user_id, today, p_seconds, charge);
  return true;
end;
$$;
revoke all on function public.reserve_atlas_audio_pilot(uuid,uuid,integer) from public, anon, authenticated;
grant execute on function public.reserve_atlas_audio_pilot(uuid,uuid,integer) to service_role;
