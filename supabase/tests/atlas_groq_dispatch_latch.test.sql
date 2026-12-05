BEGIN;
SELECT plan(21);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('ce000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','groq-latch-fixture@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES ('ce000000-0000-4000-8000-000000000003');
INSERT INTO public.atlas_founder_operators(user_id) VALUES ('ce000000-0000-4000-8000-000000000003');
INSERT INTO eligibility_private.age_declarations(user_id,status) VALUES ('ce000000-0000-4000-8000-000000000003','adult');
INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
VALUES ('ce000000-0000-4000-8000-000000000003','adult_18_plus','approved',now(),now()+interval '1 day','groq-test-003');
UPDATE public.atlas_financial_controls SET emergency_shutdown=false,individual_daily_budget_micro_kes=1000000000,global_daily_budget_micro_kes=2500000000 WHERE id=1;
SELECT public.atlas_grant_allowance('ce000000-0000-4000-8000-000000000003','builder','groq-latch-fixture',now()+interval '30 days','subscription');
UPDATE public.atlas_groq_limit_config SET enabled=true,compliance_enabled=true,cooldown_until=NULL,
  provider_terms_reviewed_at=now(),provider_terms_evidence_ref='terms-test-003',
  retention_reviewed_at=now(),retention_evidence_ref='retention-test-003',
  verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='adult-test-003' WHERE id=1;
INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1024,now()+interval '1 day','synthetic test fixture only');
SELECT public.atlas_claim_operation('ce000000-0000-4000-8000-000000000003','one','chat',repeat('a',64));
SELECT public.atlas_claim_operation('ce000000-0000-4000-8000-000000000003','two','chat',repeat('b',64));
SELECT public.atlas_claim_operation('ce000000-0000-4000-8000-000000000003','three','chat',repeat('c',64));
SELECT is(public.atlas_groq_input_cap(700),1300,'preflight cap leaves output inside account minute quota');
SELECT is(public.atlas_groq_input_cap(2001),0,'preflight cap closes when completion alone exceeds quota');
SELECT ok(public.atlas_groq_input_cap(NULL) IS NULL,'invalid completion limit fails closed');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000003','one',1,100,200,'free')->>'reserved','true','first request reserves');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000003','two',1,100,200,'free')->>'reserved','true','second request reserves independently');
CREATE TEMP TABLE latch_fixture(name text PRIMARY KEY, request_uuid uuid, lease uuid);
INSERT INTO latch_fixture(name,request_uuid) SELECT request_id,id FROM public.atlas_usage_requests
WHERE user_id='ce000000-0000-4000-8000-000000000003' AND request_id IN ('one','two');
UPDATE latch_fixture SET lease=public.atlas_groq_begin_dispatch(request_uuid) WHERE name='one';
SELECT ok((SELECT lease IS NOT NULL FROM latch_fixture WHERE name='one'),'first instance acquires durable latch');
SELECT ok(public.atlas_groq_begin_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='two')) IS NULL,'another instance is blocked');
SELECT ok(NOT public.atlas_groq_finish_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='one'),gen_random_uuid(),NULL),'wrong lease cannot unlock');
SELECT ok(NOT public.atlas_groq_finish_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='one'),(SELECT lease FROM latch_fixture WHERE name='one'),86401),'invalid cooldown cannot unlock');
SELECT ok(public.atlas_groq_begin_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='two')) IS NULL,'failed write leaves durable block');
SELECT ok(public.atlas_groq_finish_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='one'),(SELECT lease FROM latch_fixture WHERE name='one'),30),'cooldown and release commit together');
SELECT ok((SELECT cooldown_until > clock_timestamp() FROM public.atlas_groq_limit_config WHERE id=1),'cooldown persisted before next dispatch');
SELECT ok(public.atlas_groq_begin_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='one')) IS NULL,'released request cannot dispatch twice');
SELECT ok(public.atlas_groq_begin_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='two')) IS NULL,'cooldown blocks the second instance');
UPDATE public.atlas_groq_limit_config SET cooldown_until=NULL WHERE id=1;
-- Cooldown denial removed the second quota reservation. Reserve a fresh one.
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000003','three',1,100,200,'free')->>'reserved','true','fresh request reserves after cooldown');
INSERT INTO latch_fixture(name,request_uuid) SELECT 'three',id FROM public.atlas_usage_requests
WHERE user_id='ce000000-0000-4000-8000-000000000003' AND request_id='three';
UPDATE latch_fixture SET lease=public.atlas_groq_begin_dispatch(request_uuid) WHERE name='three';
SELECT ok((SELECT lease IS NOT NULL FROM latch_fixture WHERE name='three'),'fresh request acquires latch');
SELECT ok(NOT has_function_privilege('service_role','public.atlas_groq_dispatch_authorized(uuid)','EXECUTE'),'stale edge cannot bypass latch');
SELECT ok(NOT has_table_privilege('service_role','public.atlas_groq_dispatch_latch','UPDATE'),'latch is only writable through guarded RPCs');
SELECT set_config('request.jwt.claim.sub','ce000000-0000-4000-8000-000000000003',true);
SELECT throws_ok($$SELECT public.atlas_groq_recover_dispatch('recovery-test')$$,'P0001','GROQ_RECOVERY_CONTROLS_REQUIRED','operator cannot recover with generation active');
UPDATE public.atlas_financial_controls SET emergency_shutdown=true WHERE id=1;
UPDATE public.atlas_groq_limit_config SET enabled=false WHERE id=1;
UPDATE public.atlas_groq_dispatch_latch SET acquired_at=clock_timestamp()-interval '6 minutes' WHERE id=1;
SELECT ok(public.atlas_groq_recover_dispatch('recovery-test'),'operator can recover only after controls are closed and evidence recorded');
SELECT ok(NOT public.atlas_groq_finish_dispatch((SELECT request_uuid FROM latch_fixture WHERE name='three'),(SELECT lease FROM latch_fixture WHERE name='three'),NULL),'recovered stale lease cannot unlock a later dispatch');
SELECT * FROM finish();
ROLLBACK;
