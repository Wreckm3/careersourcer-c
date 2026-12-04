BEGIN;
SELECT plan(29);
SELECT set_config('test.feedback_operator', gen_random_uuid()::text, true);
SELECT set_config('test.feedback_tester', gen_random_uuid()::text, true);
SELECT set_config('test.feedback_ordinary', gen_random_uuid()::text, true);
SELECT set_config('test.feedback_revoked', gen_random_uuid()::text, true);
SELECT set_config('test.feedback_expired', gen_random_uuid()::text, true);
INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', id::text || '@example.test', '', now(), '{}', '{}', now(), now()
FROM (VALUES (current_setting('test.feedback_operator')::uuid), (current_setting('test.feedback_tester')::uuid), (current_setting('test.feedback_ordinary')::uuid), (current_setting('test.feedback_revoked')::uuid), (current_setting('test.feedback_expired')::uuid)) AS users(id);
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES (current_setting('test.feedback_operator')::uuid);
INSERT INTO public.atlas_founder_operators(user_id) VALUES (current_setting('test.feedback_operator')::uuid);
INSERT INTO public.atlas_beta_access(user_id, granted_by, granted_at, expires_at, revoked_at, credit_allowance)
VALUES
  (current_setting('test.feedback_tester')::uuid, current_setting('test.feedback_operator')::uuid, now()-interval '1 day', now()+interval '29 days', NULL, 100),
  (current_setting('test.feedback_revoked')::uuid, current_setting('test.feedback_operator')::uuid, now()-interval '1 day', now()+interval '29 days', now(), 100),
  (current_setting('test.feedback_expired')::uuid, current_setting('test.feedback_operator')::uuid, now()-interval '31 days', now()-interval '1 day', NULL, 100);
SELECT set_config('test.feedback_wallet_before', COALESCE((SELECT row_to_json(wallet)::text FROM public.atlas_credit_wallets wallet WHERE user_id = current_setting('test.feedback_tester')::uuid), 'null'), true);
SELECT set_config('test.feedback_ledger_before', (SELECT count(*)::text FROM public.atlas_credit_ledger WHERE user_id = current_setting('test.feedback_tester')::uuid), true);

SELECT ok(NOT has_table_privilege('authenticated', 'public.atlas_beta_feedback', 'SELECT,INSERT,UPDATE,DELETE'), 'authenticated clients cannot access feedback directly');
SELECT ok(NOT has_function_privilege('anon', 'public.submit_beta_feedback(text,text,integer)', 'EXECUTE'), 'anonymous role cannot submit');
SELECT ok(NOT has_function_privilege('anon', 'public.list_beta_feedback(text,integer)', 'EXECUTE'), 'anonymous role cannot list');
SELECT set_config('request.jwt.claim.sub', current_setting('test.feedback_ordinary'), true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.submit_beta_feedback('bug','broken',NULL) $$, '42501', 'BETA_FEEDBACK_ACCESS_REQUIRED', 'ordinary account cannot submit');
SELECT throws_ok($$ SELECT * FROM public.list_beta_feedback(NULL) $$, '42501', 'ATLAS_OPERATOR_REQUIRED', 'ordinary account cannot list');
SELECT throws_ok($$ SELECT public.set_beta_feedback_status(gen_random_uuid(),'resolved') $$, '42501', 'ATLAS_OPERATOR_REQUIRED', 'ordinary account cannot change status');
SELECT set_config('request.jwt.claim.sub', current_setting('test.feedback_revoked'), true);
SELECT throws_ok($$ SELECT public.submit_beta_feedback('bug','broken',NULL) $$, '42501', 'BETA_FEEDBACK_ACCESS_REQUIRED', 'revoked beta access cannot submit');
SELECT set_config('request.jwt.claim.sub', current_setting('test.feedback_expired'), true);
SELECT throws_ok($$ SELECT public.submit_beta_feedback('bug','broken',NULL) $$, '42501', 'BETA_FEEDBACK_ACCESS_REQUIRED', 'expired beta access cannot submit');
SELECT set_config('request.jwt.claim.sub', current_setting('test.feedback_tester'), true);
SELECT throws_ok($$ SELECT public.submit_beta_feedback('invalid','broken',NULL) $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'unknown category rejected');
SELECT throws_ok($$ SELECT public.submit_beta_feedback('bug',E' \n\t ',NULL) $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'blank description rejected');
SELECT throws_ok($$ SELECT public.submit_beta_feedback('bug',repeat('x',2001),NULL) $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'oversized description rejected');
SELECT throws_ok($$ SELECT public.submit_beta_feedback('bug','broken',6) $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'rating outside range rejected');
SELECT set_config('test.feedback_id', public.submit_beta_feedback('bug', '  This broke  ', 3)::text, true);
SELECT throws_ok($$ SELECT * FROM public.list_beta_feedback(NULL) $$, '42501', 'ATLAS_OPERATOR_REQUIRED', 'tester cannot list feedback');
SELECT throws_ok($$ SELECT public.set_beta_feedback_status(current_setting('test.feedback_id')::uuid,'resolved') $$, '42501', 'ATLAS_OPERATOR_REQUIRED', 'tester cannot update feedback');
SELECT public.submit_beta_feedback('poor_ai_response', 'response', NULL);
SELECT public.submit_beta_feedback('confusing_explanation', 'explanation', 1);
SELECT public.submit_beta_feedback('learning_difficulty', 'difficulty', 5);
SELECT public.submit_beta_feedback('feature_suggestion', 'suggestion', NULL);
SELECT throws_ok($$ SELECT public.submit_beta_feedback('general','sixth',NULL) $$, 'P0001', 'BETA_FEEDBACK_RATE_LIMIT', 'sixth submission within an hour is rate limited');
RESET ROLE;
SELECT is((SELECT description FROM public.atlas_beta_feedback WHERE id = current_setting('test.feedback_id')::uuid), 'This broke', 'description is trimmed');
SELECT is((SELECT status FROM public.atlas_beta_feedback WHERE id = current_setting('test.feedback_id')::uuid), 'new', 'submission starts as new');
SELECT is(COALESCE((SELECT row_to_json(wallet)::text FROM public.atlas_credit_wallets wallet WHERE user_id = current_setting('test.feedback_tester')::uuid), 'null'), current_setting('test.feedback_wallet_before'), 'feedback does not change the credit wallet');
SELECT is((SELECT count(*)::text FROM public.atlas_credit_ledger WHERE user_id = current_setting('test.feedback_tester')::uuid), current_setting('test.feedback_ledger_before'), 'feedback does not create credit ledger entries');
SELECT set_config('request.jwt.claim.sub', current_setting('test.feedback_operator'), true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::integer FROM public.list_beta_feedback('bug')), 1, 'operator can filter by category');
SELECT is((SELECT count(*)::integer FROM public.list_beta_feedback(NULL)), 5, 'operator can review submissions');
SELECT is((SELECT count(*)::integer FROM public.list_beta_feedback(NULL, 5)), 0, 'offset advances the operator list');
SELECT throws_ok($$ SELECT * FROM public.list_beta_feedback(NULL,-1) $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'negative offset rejected');
SELECT throws_ok($$ SELECT * FROM public.list_beta_feedback('invalid') $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'invalid category filter rejected');
SELECT throws_ok($$ SELECT public.set_beta_feedback_status(current_setting('test.feedback_id')::uuid, 'invalid') $$, '22023', 'BETA_FEEDBACK_INVALID_INPUT', 'invalid status rejected');
SELECT is(public.set_beta_feedback_status(current_setting('test.feedback_id')::uuid, 'investigating'), true, 'operator can investigate feedback');
SELECT is(public.set_beta_feedback_status(current_setting('test.feedback_id')::uuid, 'resolved'), true, 'operator can resolve feedback');
SELECT is((SELECT status FROM public.list_beta_feedback('bug')), 'resolved', 'resolved status is visible to operators');
SELECT is(public.set_beta_feedback_status(gen_random_uuid(), 'new'), false, 'unknown feedback cannot be changed');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
