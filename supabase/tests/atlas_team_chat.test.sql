BEGIN;
SELECT plan(19);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
SELECT ('ae000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','atlas-team-'||n||'@example.test','',now(),'{}','{}',now(),now() FROM generate_series(1,3) n;
INSERT INTO public.teams(id,name,created_by,is_discoverable) VALUES ('ae000000-0000-4000-8000-000000000010','Atlas team fixture','ae000000-0000-4000-8000-000000000001',false);
INSERT INTO public.team_members(team_id,user_id,role,status) VALUES
('ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000001','owner','active'),
('ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000002','member','active');
INSERT INTO public.team_projects(id,team_id,created_by,name) VALUES ('ae000000-0000-4000-8000-000000000020','ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000001','Project fixture');
INSERT INTO public.team_project_messages(id,team_id,project_id,author_id,body,created_at) VALUES
('ae000000-0000-4000-8000-000000000030','ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000020','ae000000-0000-4000-8000-000000000002','@Atlas OLD_PRIVATE_HISTORY',now()-interval '1 hour');
SELECT ok(NOT has_function_privilege('anon','public.get_team_atlas_context(uuid)','EXECUTE'),'anonymous cannot ask Atlas');
SELECT ok(NOT has_function_privilege('authenticated','public.publish_team_atlas_reply(uuid,uuid,timestamptz,uuid,text)','EXECUTE'),'client cannot forge an Atlas reply');
SELECT ok(NOT has_column_privilege('authenticated','public.team_project_messages','atlas_reply_to','INSERT'),'client cannot forge Atlas author');
SELECT ok(NOT has_column_privilege('authenticated','public.team_projects','atlas_enabled_at','UPDATE'),'client cannot bypass owner toggle');
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT ok(public.get_team_atlas_context('ae000000-0000-4000-8000-000000000030') IS NULL,'off by default');
SELECT throws_ok($$SELECT public.set_team_atlas_enabled('ae000000-0000-4000-8000-000000000020',true)$$,'42501','TEAM_OWNER_REQUIRED','ordinary member cannot enable');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is(public.set_team_atlas_enabled('ae000000-0000-4000-8000-000000000020',true),true,'owner can opt in');
RESET ROLE;
INSERT INTO public.team_project_messages(id,team_id,project_id,author_id,body,created_at) VALUES
('ae000000-0000-4000-8000-000000000031','ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000020','ae000000-0000-4000-8000-000000000001','Shared milestone discussion',clock_timestamp()+interval '1 second'),
('ae000000-0000-4000-8000-000000000032','ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000020','ae000000-0000-4000-8000-000000000002','@Atlas plan the sprint',clock_timestamp()+interval '2 seconds'),
('ae000000-0000-4000-8000-000000000033','ae000000-0000-4000-8000-000000000010','ae000000-0000-4000-8000-000000000020','ae000000-0000-4000-8000-000000000002','ordinary message',clock_timestamp()+interval '3 seconds');
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is(public.get_team_atlas_context('ae000000-0000-4000-8000-000000000032')->>'question','plan the sprint','author can request an explicit mention');
SELECT ok((public.get_team_atlas_context('ae000000-0000-4000-8000-000000000032')::text LIKE '%Shared milestone discussion%') AND (public.get_team_atlas_context('ae000000-0000-4000-8000-000000000032')::text NOT LIKE '%OLD_PRIVATE_HISTORY%'),'context excludes pre-opt-in messages');
SELECT ok(public.get_team_atlas_context('ae000000-0000-4000-8000-000000000030') IS NULL,'cannot invoke old mention');
SELECT ok(public.get_team_atlas_context('ae000000-0000-4000-8000-000000000033') IS NULL,'ordinary message cannot invoke Atlas');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT ok(public.get_team_atlas_context('ae000000-0000-4000-8000-000000000032') IS NULL,'even owner cannot invoke another member message');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
SELECT ok(public.get_team_atlas_context('ae000000-0000-4000-8000-000000000032') IS NULL,'outsider cannot load team context');
RESET ROLE;
SELECT throws_ok($$SELECT public.publish_team_atlas_reply('ae000000-0000-4000-8000-000000000032','ae000000-0000-4000-8000-000000000002',(SELECT atlas_enabled_at FROM public.team_projects WHERE id='ae000000-0000-4000-8000-000000000020'),'ae000000-0000-4000-8000-000000000040','Unpriced')$$,'42501','ATLAS_REPLY_NOT_SETTLED','reply requires priced settlement');
INSERT INTO public.atlas_usage_requests(id,request_id,user_id,period_key,model,status,reserved_credits,reserved_budget_micro_kes,actual_credits,actual_budget_micro_kes,reconciliation,settled_at) VALUES
('ae000000-0000-4000-8000-000000000040','ae000000-0000-4000-8000-000000000032','ae000000-0000-4000-8000-000000000002','fixture','fixture','settled',2,100000,2,50000,'provider_usage_priced',now());
SELECT lives_ok($$SELECT public.publish_team_atlas_reply('ae000000-0000-4000-8000-000000000032','ae000000-0000-4000-8000-000000000002',(SELECT atlas_enabled_at FROM public.team_projects WHERE id='ae000000-0000-4000-8000-000000000020'),'ae000000-0000-4000-8000-000000000040','A shared plan')$$,'priced reply is stored');
SELECT lives_ok($$SELECT public.publish_team_atlas_reply('ae000000-0000-4000-8000-000000000032','ae000000-0000-4000-8000-000000000002',(SELECT atlas_enabled_at FROM public.team_projects WHERE id='ae000000-0000-4000-8000-000000000020'),'ae000000-0000-4000-8000-000000000040','Duplicate')$$,'duplicate publish is idempotent');
SELECT is((SELECT count(*) FROM public.team_project_messages WHERE atlas_reply_to='ae000000-0000-4000-8000-000000000032'),1::bigint,'exactly one reply');
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM public.team_project_messages WHERE atlas_reply_to='ae000000-0000-4000-8000-000000000032'),0::bigint,'outsider cannot read shared Atlas reply');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','ae000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is(public.set_team_atlas_enabled('ae000000-0000-4000-8000-000000000020',false),false,'owner can disable');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
