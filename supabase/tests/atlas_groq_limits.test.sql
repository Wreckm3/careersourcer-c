BEGIN;
SELECT plan(40);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('ce000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','groq-limit-fixture@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES ('ce000000-0000-4000-8000-000000000001');
UPDATE public.atlas_financial_controls SET emergency_shutdown=false, individual_daily_budget_micro_kes=1000000000, global_daily_budget_micro_kes=2500000000 WHERE id=1;
SELECT public.atlas_grant_allowance('ce000000-0000-4000-8000-000000000001','builder','groq-limit-fixture',now()+interval '30 days','subscription');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','disabled',1,100,200,'free')->>'reason','groq_disabled','Groq gate defaults disabled');
UPDATE public.atlas_groq_limit_config SET enabled=true,compliance_enabled=true,
  provider_terms_reviewed_at=now(),provider_terms_evidence_ref='terms-test-001',
  retention_reviewed_at=now(),retention_evidence_ref='retention-test-001',
  verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='adult-test-001'
WHERE id=1;
INSERT INTO eligibility_private.age_declarations(user_id,status)
VALUES ('ce000000-0000-4000-8000-000000000001','adult');
INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
VALUES ('ce000000-0000-4000-8000-000000000001','adult_18_plus','approved',now(),now()+interval '1 day','groq-test-001');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','unpriced',1,100,200,'free')->>'reason','pricing_unavailable','no verified pricing fails closed');
INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1024,now()+interval '1 day','synthetic test fixture only');
UPDATE eligibility_private.account_reviews SET decision='withdrawn'
WHERE user_id='ce000000-0000-4000-8000-000000000001';
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','no-independent-review',1,100,200,'free')->>'reason','provider_eligibility_required','self-declared adult status alone cannot authorize Groq');
UPDATE eligibility_private.account_reviews SET decision='approved'
WHERE user_id='ce000000-0000-4000-8000-000000000001';
UPDATE eligibility_private.age_declarations
SET status='teen_13_17',adult_eligible_on=(now() AT TIME ZONE 'UTC')::date + 30
WHERE user_id='ce000000-0000-4000-8000-000000000001';
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','self-declared-underage',1,100,200,'free')->>'reason','age_eligibility_required','verified adult review cannot override an underage declaration');
DELETE FROM eligibility_private.age_declarations WHERE user_id='ce000000-0000-4000-8000-000000000001';
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','unknown-age',1,100,200,'free')->>'reason','age_eligibility_required','unknown declared age cannot reach Groq despite adult review');
INSERT INTO eligibility_private.age_declarations(user_id,status)
VALUES ('ce000000-0000-4000-8000-000000000001','adult');
UPDATE public.atlas_financial_controls SET emergency_shutdown=true WHERE id=1;
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','shutdown',1,100,200,'free')->>'reason','generation_unavailable','emergency shutdown blocks reserve');
UPDATE public.atlas_financial_controls SET emergency_shutdown=false WHERE id=1;
UPDATE public.atlas_groq_limit_config SET requests_per_minute=1 WHERE id=1;
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','first',1,100,200,'free')->>'reserved','true','eligible request reserves credit and provider quota');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','first',1,100,200,'free')->>'duplicate','true','duplicate request cannot dispatch again');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','second',1,100,200,'free')->>'reason','rate_limited','minute request cap enforced');
SELECT is((SELECT count(*) FROM public.atlas_groq_rate_reservations),1::bigint,'denials and duplicates do not reserve quota');
UPDATE public.atlas_groq_limit_config SET requests_per_minute=30,tokens_per_minute=400 WHERE id=1;
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','tokens',1,100,200,'free')->>'reason','rate_limited','input and maximum output count against token cap');
UPDATE public.atlas_groq_rate_reservations SET created_at=clock_timestamp()-interval '2 minutes';
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','after-window',1,100,200,'free')->>'reserved','true','minute quota recovers after window');
SELECT ok(public.atlas_record_groq_response_id(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='after-window'),
  'chatcmpl-groq-fixture-001'
),'upstream ID can be stored before full-stream usage arrives');
SELECT is((SELECT provider_response_id FROM public.atlas_metering_snapshots
  WHERE request_uuid=(SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='after-window')),
  'chatcmpl-groq-fixture-001','interrupted stream remains traceable for manual reconciliation');
SELECT ok(public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='after-window')),'current independent review authorizes dispatch');
UPDATE eligibility_private.account_reviews SET decision='withdrawn'
WHERE user_id='ce000000-0000-4000-8000-000000000001';
SELECT ok(NOT public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='after-window')),'revoked adult review blocks later dispatch');
SELECT is((SELECT count(*) FROM public.atlas_groq_rate_reservations)::integer,1,'revocation before dispatch releases provider quota reservation');
UPDATE eligibility_private.account_reviews SET decision='approved'
WHERE user_id='ce000000-0000-4000-8000-000000000001';
UPDATE public.atlas_groq_limit_config SET tokens_per_minute=2000 WHERE id=1;
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','settlement',1,100,200,'free')->>'reserved','true','settlement fixture reserves once');
SELECT ok(public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='settlement')),'approved review authorizes settlement fixture');
SELECT ok(public.atlas_record_groq_response_id(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='settlement'),
  'chatcmpl-groq-settlement-001'
),'settlement response ID is recorded');
SELECT is(public.atlas_settle_groq_metered_request(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='settlement'),
  true,100,10,50,5,'chatcmpl-groq-settlement-001')->>'status','settled','verified Groq usage settles through existing financial ledger');
SELECT is((SELECT reasoning_tokens FROM public.atlas_usage_requests
  WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='settlement'),5,'reasoning tokens are stored as a subset, not extra output');
SELECT is(public.atlas_settle_groq_metered_request(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='settlement'),
  true,100,10,50,5,'chatcmpl-groq-settlement-001')->>'duplicate','true','duplicate Groq settlement cannot double charge');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','reconciliation',1,100,200,'free')->>'reserved','true','interrupted request reserves credit for verified reconciliation');
SELECT ok(public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation')),'independently verified adult can dispatch interrupted request');
SELECT ok(public.atlas_record_groq_response_id(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation'),
  'chatcmpl-groq-reconcile-001'
),'interrupted response is linked before final usage');
SELECT is(public.atlas_settle_groq_metered_request(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation'),
  true,NULL,NULL,NULL,NULL,'chatcmpl-groq-reconcile-001')->>'status','uncertain','interrupted output remains reserved until provider reconciliation');
UPDATE public.atlas_usage_requests SET created_at=now()-interval '15 minutes'
WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation';
SELECT throws_ok(
  $$SELECT public.atlas_reconcile_groq_metered_request(
    (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation'),
    'priced',false,'fixture-verified-groq-usage',100,10,50,5,'chatcmpl-groq-wrong-id')$$,
  'P0001','GROQ_RESPONSE_ID_MISMATCH','reconciliation rejects a different observed provider ID');
SELECT is((SELECT provider_response_id FROM public.atlas_metering_snapshots WHERE request_uuid=(
  SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation')),
  'chatcmpl-groq-reconcile-001','failed reconciliation preserves the observed provider ID');
SELECT is(public.atlas_reconcile_groq_metered_request(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation'),
  'priced',false,'fixture-verified-groq-usage',100,10,50,5,'chatcmpl-groq-reconcile-001')->>'reasoning_tokens','5','manual reconciliation prices Groq output and preserves reasoning subset');
SELECT is((SELECT reasoning_tokens FROM public.atlas_usage_requests
  WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation'),5,'reconciled reasoning token count is audited on usage row');
SELECT is((SELECT count(*) FROM public.atlas_request_reconciliations
  WHERE request_uuid=(SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconciliation')),1::bigint,'Groq reconciliation uses the existing unique audit record');
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','reconcile-unknown-id',1,100,200,'free')->>'reserved','true','reconciliation fixture without a response ID reserves');
SELECT public.atlas_settle_groq_metered_request((SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconcile-unknown-id'),true,NULL,NULL,NULL,NULL,NULL);
UPDATE public.atlas_usage_requests SET created_at=now()-interval '15 minutes'
WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconcile-unknown-id';
SELECT is(public.atlas_reconcile_groq_metered_request(
  (SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconcile-unknown-id'),
  'priced',false,'fixture-verified-groq-usage',100,10,50,5,'chatcmpl-groq-later-id')->>'reconciled','true','independently verified ID can reconcile when no ID was captured');
SELECT is((SELECT provider_response_id FROM public.atlas_metering_snapshots WHERE request_uuid=(
  SELECT id FROM public.atlas_usage_requests WHERE user_id='ce000000-0000-4000-8000-000000000001' AND request_id='reconcile-unknown-id')),
  'chatcmpl-groq-later-id','later verified provider ID is recorded');
SELECT public.atlas_groq_cooldown(30);
SELECT is(public.atlas_reserve_groq_request('ce000000-0000-4000-8000-000000000001','cooldown',1,10,10,'free')->>'reason','provider_cooldown','provider cooldown blocks dispatch');
SELECT ok((SELECT cooldown_until > clock_timestamp() FROM public.atlas_groq_limit_config WHERE id=1),'cooldown persists globally');
SELECT ok(NOT has_function_privilege('authenticated','public.atlas_reserve_groq_request(uuid,text,integer,integer,integer,public.subscription_tier)','EXECUTE') AND NOT has_function_privilege('anon','public.atlas_groq_cooldown(integer)','EXECUTE'),'quota RPCs are server only');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_groq_rate_reservations','SELECT') AND NOT has_table_privilege('service_role','public.atlas_groq_limit_config','UPDATE'),'quota state is not client writable');
SELECT ok(NOT has_function_privilege('authenticated','public.atlas_groq_dispatch_authorized(uuid)','EXECUTE'),'dispatch recheck is server only');
SELECT * FROM finish();
ROLLBACK;
