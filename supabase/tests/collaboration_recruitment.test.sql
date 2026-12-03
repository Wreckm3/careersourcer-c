BEGIN;
SELECT plan(22);

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
SELECT id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
FROM unnest(ARRAY['c1100000-0000-4000-8000-000000000001'::uuid,'c1100000-0000-4000-8000-000000000002'::uuid,'c1100000-0000-4000-8000-000000000003'::uuid,'c1100000-0000-4000-8000-000000000004'::uuid]) id;
SELECT set_config('request.jwt.claim.sub', 'c1100000-0000-4000-8000-000000000001', true);
SELECT set_config('test.recruit_team', public.create_team('Recruiting', true)::text, true);
SELECT set_config('test.private_team', public.create_team('Private', false)::text, true);
SELECT public.update_team_recruitment(current_setting('test.recruit_team')::uuid, 'Team', ARRAY['Testing'], ARRAY['Developer'], true, 'technology', 'Project', ARRAY['beginner'], 'Tell us more');
INSERT INTO public.collaboration_usernames(user_id, username) VALUES ('c1100000-0000-4000-8000-000000000002', 'recruitapplicant');
SET LOCAL ROLE authenticated;

SELECT ok(NOT has_function_privilege('authenticated', 'public.request_to_join_team(uuid)', 'EXECUTE'), 'legacy join request cannot bypass application validation');
SELECT ok(NOT has_function_privilege('authenticated', 'public.request_to_join_team_unchecked_recruitment(uuid)', 'EXECUTE'), 'underlying join implementation is not directly callable');
SELECT set_config('request.jwt.claim.sub', 'c1100000-0000-4000-8000-000000000002', true);
SELECT throws_ok($$ SELECT public.update_team_recruitment(current_setting('test.recruit_team')::uuid, '', ARRAY[]::text[], ARRAY[]::text[], true, '', '', ARRAY[]::text[], '') $$, '42501', 'NOT_TEAM_MANAGER', 'nonmanager cannot edit recruitment');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.private_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', 'Help', 'Learn') $$, 'P0001', 'RECRUITMENT_NOT_AVAILABLE', 'private teams reject applications');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', 'Help', '') $$, '22023', 'INVALID_APPLICATION_DETAILS', 'motivation required');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY[repeat('x',81)], 'beginner', 'Help', 'Learn') $$, '22023', 'INVALID_APPLICATION_DETAILS', 'oversized skill rejected');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', repeat('x',2001), 'Learn') $$, '22023', 'INVALID_APPLICATION_DETAILS', 'oversized contribution rejected');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', 'Help', 'Learn', 'javascript:alert(1)') $$, '22023', 'INVALID_APPLICATION_DETAILS', 'unsafe URLs rejected');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Designer', ARRAY['Testing'], 'beginner', 'Help', 'Learn') $$, '22023', 'ROLE_OR_EXPERIENCE_NOT_AVAILABLE', 'unoffered roles rejected');
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'advanced', 'Help', 'Learn') $$, '22023', 'ROLE_OR_EXPERIENCE_NOT_AVAILABLE', 'unoffered experience rejected');
SELECT lives_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', E'Help\nteam', 'Learn', 'https://example.test/?source=app#work') $$, 'open recruitment accepts valid application and multiline text');
SELECT set_config('test.application', (SELECT id::text FROM public.team_join_requests WHERE requester_id = auth.uid() AND team_id = current_setting('test.recruit_team')::uuid), true);
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', 'Changed', 'Changed') $$, 'P0001', 'APPLICATION_ALREADY_PENDING', 'duplicate pending application rejected');
SELECT is((SELECT intended_contribution FROM public.team_join_requests WHERE id = current_setting('test.application')::uuid), E'Help\nteam', 'duplicate request does not overwrite details');
SELECT throws_ok($$ SELECT public.approve_team_join_request(current_setting('test.application')::uuid) $$, '42501', 'NOT_TEAM_MANAGER', 'applicant cannot approve own application');
SELECT throws_ok($$ SELECT * FROM public.get_team_application_usernames(current_setting('test.recruit_team')::uuid) $$, '42501', 'NOT_TEAM_MANAGER', 'applicant cannot read manager usernames');
SELECT is((SELECT team_name FROM public.get_my_team_application_names() WHERE request_id = current_setting('test.application')::uuid), 'Recruiting', 'applicant can retrieve only their own application team name');
SELECT set_config('request.jwt.claim.sub', 'c1100000-0000-4000-8000-000000000003', true);
SELECT is((SELECT count(*)::integer FROM public.team_join_requests WHERE id = current_setting('test.application')::uuid), 0, 'unrelated learner cannot read application');
SELECT throws_ok($$ SELECT public.withdraw_team_join_request(current_setting('test.application')::uuid) $$, 'P0001', 'JOIN_REQUEST_NOT_AVAILABLE', 'unrelated learner cannot withdraw application');
SELECT set_config('request.jwt.claim.sub', 'c1100000-0000-4000-8000-000000000001', true);
SELECT is((SELECT username FROM public.get_team_application_usernames(current_setting('test.recruit_team')::uuid) WHERE request_id = current_setting('test.application')::uuid), 'recruitapplicant', 'manager sees applicant username');
SELECT lives_ok($$ SELECT public.approve_team_join_request(current_setting('test.application')::uuid) $$, 'manager approves application');
SELECT is((SELECT role::text FROM public.team_members WHERE team_id = current_setting('test.recruit_team')::uuid AND user_id = 'c1100000-0000-4000-8000-000000000002'), 'member', 'approval grants ordinary membership');
SELECT public.update_team_recruitment(current_setting('test.recruit_team')::uuid, 'Team', ARRAY[]::text[], ARRAY['Developer'], false, '', '', ARRAY[]::text[], '');
SELECT set_config('request.jwt.claim.sub', 'c1100000-0000-4000-8000-000000000004', true);
SELECT throws_ok($$ SELECT public.submit_team_application(current_setting('test.recruit_team')::uuid, 'Developer', ARRAY['Testing'], 'beginner', 'Help', 'Learn') $$, 'P0001', 'RECRUITMENT_NOT_AVAILABLE', 'closed recruitment rejects applications');

SELECT * FROM finish();
ROLLBACK;
