BEGIN;
SELECT plan(14);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('ce100000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','operation-a@example.test','',now(),'{}','{}',now(),now()),
       ('ce100000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','operation-b@example.test','',now(),'{}','{}',now(),now());
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','ce200000-0000-4000-8000-000000000001','chat',repeat('a',64)), 'claimed', 'new operation claims once');
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','ce200000-0000-4000-8000-000000000001','chat',repeat('a',64)), 'duplicate', 'same identity is not claimable after crash or lost response');
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','ce200000-0000-4000-8000-000000000001','chat',repeat('b',64)), 'identity_conflict', 'changed payload rejected');
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','ce200000-0000-4000-8000-000000000001','studyflow_assess',repeat('a',64)), 'identity_conflict', 'changed operation rejected');
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000002','ce200000-0000-4000-8000-000000000001','chat',repeat('a',64)), 'identity_conflict', 'different account cannot claim operation');
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','ce200000-0000-4000-8000-000000000002','chat',repeat('a',64)), 'claimed', 'intentional repeated content can use a new identity');
UPDATE public.atlas_operations SET created_at = now()-interval '90 days' WHERE operation_id='ce200000-0000-4000-8000-000000000001';
SELECT is(public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','ce200000-0000-4000-8000-000000000001','chat',repeat('a',64)), 'duplicate', 'stale pending operations are never reclaimed automatically');
INSERT INTO public.atlas_usage_requests(request_id,user_id,period_key,model,status,reserved_credits,reserved_budget_micro_kes)
VALUES ('ce200000-0000-4000-8000-000000000002','ce100000-0000-4000-8000-000000000001','synthetic-period','synthetic-model','settled',1,1);
SELECT throws_ok($$SELECT public.atlas_claim_operation('ce100000-0000-4000-8000-000000000001','id','chat','not-a-hash')$$,'22023','INVALID_ATLAS_OPERATION','invalid fingerprints rejected');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_operations','SELECT') AND NOT has_function_privilege('authenticated','public.atlas_claim_operation(uuid,text,text,text)','EXECUTE') AND NOT has_function_privilege('anon','public.atlas_my_operations()','EXECUTE'),'operation fingerprints and claims are private');
SELECT set_config('request.jwt.claim.sub','ce100000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::integer FROM public.atlas_my_operations()),2,'authenticated user can list own operation statuses across devices');
SELECT is((SELECT accounting_status FROM public.atlas_my_operation('ce200000-0000-4000-8000-000000000001')),'pending','lost pre-reservation result is still pending and never silently retried');
SELECT is((SELECT accounting_status FROM public.atlas_my_operation('ce200000-0000-4000-8000-000000000002')),'settled','authenticated account can inspect completed accounting state');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','ce100000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::integer FROM public.atlas_my_operations()),0,'different account cannot list operations');
SELECT is((SELECT count(*)::integer FROM public.atlas_my_operation('ce200000-0000-4000-8000-000000000001')),0,'different account cannot look up operation by ID');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
