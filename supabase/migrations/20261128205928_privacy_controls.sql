-- Phase 1 privacy controls. No account or payment records are deleted.
-- Keep the request intake closed until a trained operator can fulfil requests.
create table public.privacy_request_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false
);
insert into public.privacy_request_settings(id, enabled) values (true, false);
alter table public.privacy_request_settings enable row level security;
revoke all on public.privacy_request_settings from public, anon, authenticated;
grant select on public.privacy_request_settings to authenticated;
grant select, update on public.privacy_request_settings to service_role;
create policy privacy_settings_read on public.privacy_request_settings
  for select to authenticated using (true);

create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  kind text not null check (kind in ('access_export', 'account_deletion', 'atlas_memory_removal', 'correction', 'restriction_objection')),
  status text not null default 'requested' check (status in ('requested', 'processing', 'completed', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index privacy_requests_one_open_kind on public.privacy_requests(user_id, kind)
  where status in ('requested', 'processing');
create index privacy_requests_user_created on public.privacy_requests(user_id, created_at desc);
create index privacy_requests_status_created on public.privacy_requests(status, created_at);
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from public, anon, authenticated;
grant select on public.privacy_requests to authenticated;
grant insert (kind) on public.privacy_requests to authenticated;
grant select, insert, update, delete on public.privacy_requests to service_role;
create policy privacy_requests_read_own on public.privacy_requests
  for select to authenticated using ((select auth.uid()) = user_id);
create policy privacy_requests_submit_own on public.privacy_requests
  for insert to authenticated with check (
    (select auth.uid()) = user_id and status = 'requested'
    and exists (select 1 from public.privacy_request_settings where id and enabled)
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') = 'false'
  );
create trigger privacy_requests_set_updated_at before update on public.privacy_requests
  for each row execute function public.set_updated_at();

-- Remove the direct external-contact channel, including direct Data API access.
-- Keep existing values inaccessible to ordinary clients, for controlled retention review.
-- Revoke table-level rights AND any explicit contact-column grants.
revoke all on public.pool_profiles from public, anon, authenticated;
revoke select (contact_link), insert (contact_link), update (contact_link), references (contact_link)
  on public.pool_profiles from public, anon, authenticated;
grant select (user_id, display_name, headline, bio, branches, looking_for, created_at, updated_at)
  on public.pool_profiles to authenticated;
grant insert (user_id, display_name, headline, bio, branches, looking_for),
      update (user_id, display_name, headline, bio, branches, looking_for),
      delete on public.pool_profiles to authenticated;
-- Existing ownership policies and the update timestamp trigger remain intact.
-- Do not grant table-level SELECT/INSERT/UPDATE back to clients.
