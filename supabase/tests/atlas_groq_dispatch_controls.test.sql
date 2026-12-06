BEGIN;
SELECT plan(8);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('ce000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','groq-dispatch-fixture@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES ('ce000000-0000-4000-8000-000000000002');
INSERT INTO eligibility_private.age_declarations(user_id,status) VALUES ('ce000000-0000-4000-8000-000000000002','adult');
INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
VALUES ('ce000000-0000-4000-8000-000000000002','adult_18_plus','approved',now(),now()+interval '1 day','groq-test-002');
UPDATE public.atlas_financial_controls SET emergency_shutdown=false,individual_daily_budget_micro_kes=1000000000,global_daily_budget_micro_kes=2500000000 WHERE id=1;
SELECT public.atlas_grant_allowance('ce000000-0000-4000-8000-000000000002','builder','groq-dispatch-fixture',now()+interval '30 days','subscription');
UPDATE public.atlas_groq_limit_config SET enabled=true,compliance_enabled=true,cooldown_until=NULL,
  provider_terms_reviewed_at=now(),provider_terms_evidence_ref='terms-test-002',
  retention_reviewed_at=now(),retention_evidence_ref='retention-test-002',
  verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='adult-test-002' WHERE id=1;
INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1024,now()+interval '1 day','synthetic test fixture only');

SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000002','before-shutdown',1,100,200,'free')->>'reserved','true','request reserves before shutdown');
UPDATE public.atlas_financial_controls SET emergency_shutdown=true WHERE id=1;
SELECT ok(NOT public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000002' AND request_id='before-shutdown')),'shutdown blocks an already reserved request');
SELECT is((SELECT count(*) FROM public.atlas_groq_rate_reservations WHERE request_uuid=(SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000002' AND request_id='before-shutdown')),0::bigint,'blocked request releases provider quota');
UPDATE public.atlas_financial_controls SET emergency_shutdown=false WHERE id=1;
SELECT ok(NOT public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000002' AND request_id='before-shutdown')),'lifting shutdown cannot revive a blocked reservation');

SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000002','before-cooldown',1,100,200,'free')->>'reserved','true','another request reserves before provider cooldown');
SELECT public.atlas_groq_cooldown(30);
SELECT ok(NOT public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000002' AND request_id='before-cooldown')),'shared cooldown blocks an already reserved request');
SELECT is((SELECT count(*) FROM public.atlas_groq_rate_reservations WHERE request_uuid=(SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000002' AND request_id='before-cooldown')),0::bigint,'cooldown-blocked request releases provider quota');
UPDATE public.atlas_groq_limit_config SET cooldown_until=NULL WHERE id=1;
SELECT ok(NOT public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000002' AND request_id='before-cooldown')),'expired cooldown cannot revive a blocked reservation');
SELECT * FROM finish();
ROLLBACK;
