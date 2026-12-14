BEGIN;
SELECT plan(10);

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('de000000-0000-4000-8000-000000000501', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'analytics-operator@example.test', '', now(), '{}', '{}', now(), now()),
  ('de000000-0000-4000-8000-000000000502', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'analytics-founder-only@example.test', '', now(), '{}', '{}', now(), now()),
  ('de000000-0000-4000-8000-000000000503', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'analytics-learner@example.test', '', now(), '{}', '{}', now(), now());

INSERT INTO public.founder_atlas_entitlements (user_id)
VALUES ('de000000-0000-4000-8000-000000000501'), ('de000000-0000-4000-8000-000000000502');
INSERT INTO public.atlas_founder_operators (user_id) VALUES ('de000000-0000-4000-8000-000000000501');

INSERT INTO public.user_progress (user_id, selected_path, completed_sessions, streak_current, updated_at)
VALUES ('de000000-0000-4000-8000-000000000503', 'technology', '["one", "two"]'::jsonb, 3, now())
ON CONFLICT (user_id) DO UPDATE SET
  selected_path = EXCLUDED.selected_path,
  completed_sessions = EXCLUDED.completed_sessions,
  streak_current = EXCLUDED.streak_current,
  updated_at = EXCLUDED.updated_at;
INSERT INTO public.collaboration_usernames (user_id, username)
VALUES ('de000000-0000-4000-8000-000000000503', 'analytics_learner')
ON CONFLICT (user_id) DO UPDATE SET username = EXCLUDED.username;
INSERT INTO public.atlas_usage_requests (request_id, user_id, period_key, model, status, reserved_credits, reserved_budget_micro_kes, actual_credits, actual_budget_micro_kes, created_at)
VALUES ('analytics-settled', 'de000000-0000-4000-8000-000000000503', 'fixture', 'fixture', 'settled', 4, 800000, 3, 600000, now());

SELECT ok(
  NOT has_function_privilege('anon', 'public.founder_analytics_allowed()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.founder_analytics_snapshot(integer)', 'EXECUTE'),
  'anonymous callers cannot execute analytics RPCs'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'founder_analytics_private.access_log', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'founder_analytics_private.access_log', 'INSERT'),
  'clients cannot read or forge analytics audit records'
);

SELECT set_config('request.jwt.claim.sub', 'de000000-0000-4000-8000-000000000503', true);
SET LOCAL ROLE authenticated;
SELECT is(public.founder_analytics_allowed(), false, 'ordinary learner is not shown the founder entry point');
SELECT throws_ok($$ SELECT public.founder_analytics_snapshot() $$, '42501', 'FOUNDER_REQUIRED', 'ordinary learner cannot read analytics');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', 'de000000-0000-4000-8000-000000000502', true);
SET LOCAL ROLE authenticated;
SELECT is(public.founder_analytics_allowed(), false, 'founder entitlement without operator role is not enough');
SELECT throws_ok($$ SELECT public.founder_analytics_snapshot() $$, '42501', 'FOUNDER_REQUIRED', 'founder entitlement alone cannot read analytics');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', 'de000000-0000-4000-8000-000000000501', true);
SET LOCAL ROLE authenticated;
SELECT is(public.founder_analytics_allowed(), true, 'dual-authorized founder may see the entry point');
SELECT is((public.founder_analytics_snapshot()->>'registered_learners')::integer, 1, 'snapshot excludes founder accounts from learner totals');
SELECT ok(
  NOT (public.founder_analytics_snapshot()->'learners' @> '[{"id":"de000000-0000-4000-8000-000000000501"}]'::jsonb)
  AND NOT (public.founder_analytics_snapshot()->'learners' @> '[{"id":"de000000-0000-4000-8000-000000000502"}]'::jsonb),
  'snapshot excludes both founder identities from learner records'
);
RESET ROLE;
SELECT is(
  (SELECT count(*)::integer FROM founder_analytics_private.access_log WHERE actor_user_id = 'de000000-0000-4000-8000-000000000501'),
  3,
  'each authorized snapshot read is audited'
);

SELECT * FROM finish();
ROLLBACK;
