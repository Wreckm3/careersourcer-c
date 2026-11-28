-- Staged eligibility infrastructure. No existing account is automatically approved.
-- No terms are published and no Auth hook is enabled by this migration.
create schema eligibility_private;
revoke all on schema eligibility_private from public, anon, authenticated;
grant usage on schema eligibility_private to authenticated, service_role;

create table eligibility_private.account_reviews (
  user_id uuid primary key references auth.users(id) on delete restrict,
  age_band text not null check (age_band in ('teen_13_17','adult_18_plus')),
  decision text not null check (decision in ('approved','withdrawn','denied')),
  reviewed_at timestamptz not null,
  valid_until timestamptz not null check (valid_until > reviewed_at),
  guardian_consent_at timestamptz,
  evidence_ref text not null check (evidence_ref ~ '^[A-Za-z0-9_-]{8,80}$'),
  check (guardian_consent_at is null or guardian_consent_at <= reviewed_at),
  check (age_band <> 'adult_18_plus' or guardian_consent_at is null),
  check (decision <> 'approved' or age_band <> 'teen_13_17' or guardian_consent_at is not null)
);
alter table eligibility_private.account_reviews enable row level security;
revoke all on eligibility_private.account_reviews from public, anon, authenticated, service_role;
grant select, insert, update on eligibility_private.account_reviews to service_role;

-- Only answers whether the current authenticated account has a valid operator
-- review. No caller-supplied target ID or ability to reveal the age/evidence.
create function eligibility_private.current_account_reviewed()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and coalesce(auth.jwt()->>'is_anonymous','false') = 'false'
    and exists (select 1 from eligibility_private.account_reviews r
      where r.user_id = auth.uid() and r.decision = 'approved'
        and r.reviewed_at <= pg_catalog.now() and r.valid_until > pg_catalog.now()
        and (r.age_band = 'adult_18_plus' or r.guardian_consent_at is not null));
$$;
revoke all on function eligibility_private.current_account_reviewed() from public, anon, authenticated, service_role;
grant execute on function eligibility_private.current_account_reviewed() to authenticated;

-- An effective agreement must be reviewed and published outside this migration.
-- Its version and exact content digest are immutable to ordinary service writes.
create table public.terms_versions (
  version text primary key check (version ~ '^[A-Za-z0-9._-]{1,64}$'),
  document_sha256 text not null check (document_sha256 ~ '^[a-f0-9]{64}$'),
  published_at timestamptz not null default now(),
  retired_at timestamptz check (retired_at >= published_at)
);
create unique index terms_one_current on public.terms_versions ((true)) where retired_at is null;
alter table public.terms_versions enable row level security;
revoke all on public.terms_versions from public, anon, authenticated, service_role;
grant select on public.terms_versions to authenticated;
grant select, insert (version,document_sha256,published_at), update (retired_at) on public.terms_versions to service_role;
create policy terms_read_current on public.terms_versions for select to authenticated using (
  retired_at is null and published_at <= (select now())
  and coalesce((select auth.jwt()->>'is_anonymous'),'false') = 'false'
);

create table public.account_terms_acceptances (
  user_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  version text not null references public.terms_versions(version) on delete restrict,
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.account_terms_acceptances enable row level security;
revoke all on public.account_terms_acceptances from public, anon, authenticated, service_role;
grant select on public.account_terms_acceptances to authenticated, service_role;
grant insert (version) on public.account_terms_acceptances to authenticated;
create policy terms_acceptances_read_own on public.account_terms_acceptances for select to authenticated
  using ((select auth.uid()) = user_id);
create policy terms_acceptances_insert_own on public.account_terms_acceptances for insert to authenticated with check (
  (select auth.uid()) = user_id
  and (select eligibility_private.current_account_reviewed())
  and exists (select 1 from public.terms_versions v where v.version = account_terms_acceptances.version
    and v.retired_at is null and v.published_at <= (select now()))
);

-- Optional temporary closed-registration safeguard. This intentionally rejects
-- ALL new account creation when installed as the Before User Created Auth hook.
-- Do not activate on production without explicit release approval. It is NOT a
-- completed 13+ onboarding system; a verified pre-registration flow must replace
-- it before new public registration opens. Existing sign-in is not its scope.
create function public.hook_careersourcer_hold_signup(event jsonb)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select pg_catalog.jsonb_build_object('error', pg_catalog.jsonb_build_object(
    'http_code', 403, 'message', 'New account registration is temporarily closed.'));
$$;
revoke all on function public.hook_careersourcer_hold_signup(jsonb) from public, anon, authenticated, service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_careersourcer_hold_signup(jsonb) to supabase_auth_admin;
