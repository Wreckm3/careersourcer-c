-- Shared public-news metadata, accessible only to trusted backend functions.
-- No learner data, external credentials or scheduler setup in the migration.
create table public.atlas_radar_daily_editions (
  edition date primary key,
  attempts integer not null default 1 check (attempts between 1 and 3),
  last_attempt_at timestamptz not null default now(),
  claim_id uuid not null,
  payload jsonb,
  published_at timestamptz,
  constraint atlas_radar_daily_payload_pair check ((payload is null) = (published_at is null)),
  constraint atlas_radar_daily_payload_shape check (payload is null or (
    jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 131072
  ))
);
alter table public.atlas_radar_daily_editions enable row level security;
revoke all on table public.atlas_radar_daily_editions from public, anon, authenticated;
grant select, insert, update, delete on table public.atlas_radar_daily_editions to service_role;

-- Atomic acquisition: a published edition is immutable; failed/abandoned attempts
-- can retry after 25 minutes, with at most three attempts per edition.
create function public.atlas_radar_claim_daily_edition(_claim_id uuid)
returns date language sql security invoker set search_path = '' as $$
  insert into public.atlas_radar_daily_editions as current_edition (edition, claim_id)
  values ((timezone('Africa/Nairobi', now()) - interval '6 hours')::date, _claim_id)
  on conflict (edition) do update
  set attempts = current_edition.attempts + 1,
      last_attempt_at = now(), claim_id = excluded.claim_id
  where current_edition.payload is null
    and current_edition.attempts < 3
    and current_edition.last_attempt_at <= now() - interval '25 minutes'
  returning edition;
$$;
revoke all on function public.atlas_radar_claim_daily_edition(uuid) from public, anon, authenticated;
grant execute on function public.atlas_radar_claim_daily_edition(uuid) to service_role;
