-- Only count attempts, never retain links or generated notes.
create table public.atlas_youtube_attempts (
  request_id uuid primary key,
  learner uuid not null references auth.users(id) on delete cascade,
  day_utc date not null
);
alter table public.atlas_youtube_attempts enable row level security;
revoke all on public.atlas_youtube_attempts from public, anon, authenticated;
create index atlas_youtube_day on public.atlas_youtube_attempts(day_utc, learner);

create function public.reserve_atlas_youtube_clip(p_learner uuid, p_request uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  today date;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-youtube-global', 0));
  today := (clock_timestamp() at time zone 'UTC')::date;
  delete from public.atlas_youtube_attempts where day_utc < today - 1;
  if (select count(*) from public.atlas_youtube_attempts where day_utc = today) >= 30
    or (select count(*) from public.atlas_youtube_attempts where day_utc = today and learner = p_learner) >= 3
  then return false; end if;
  insert into public.atlas_youtube_attempts(request_id, learner, day_utc)
    values (p_request,p_learner,today) on conflict do nothing;
  return found;
end $$;
revoke all on function public.reserve_atlas_youtube_clip(uuid,uuid) from public,anon,authenticated;
grant execute on function public.reserve_atlas_youtube_clip(uuid,uuid) to service_role;
