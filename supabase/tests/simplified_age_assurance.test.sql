BEGIN;
SELECT plan(8);

-- Synthetic, rolled-back fixtures only. No production assurance record is
-- created by this test.
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('a2000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','assurance-path@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES ('a2000000-0000-4000-8000-000000000001');
INSERT INTO eligibility_private.age_declarations(user_id,status) VALUES ('a2000000-0000-4000-8000-000000000001','adult');
INSERT INTO eligibility_private.adult_assurance_methods(method,state,reviewed_at,evidence_ref)
VALUES ('fixture_assurance','reviewed_active',now(),'method-fixture-001');
INSERT INTO eligibility_private.account_reviews(
  user_id,age_band,decision,reviewed_at,valid_until,evidence_ref,assurance_source,assurance_method
) VALUES (
  'a2000000-0000-4000-8000-000000000001','adult_18_plus','approved',now(),now()+interval '1 day',
  'assertion-fixture-001','independent_age_assurance','fixture_assurance'
);
SELECT public.atlas_grant_allowance('a2000000-0000-4000-8000-000000000001','builder','assurance-fixture',now()+interval '30 days','subscription');
UPDATE public.atlas_financial_controls
SET emergency_shutdown=false, individual_daily_budget_micro_kes=1000000000, global_daily_budget_micro_kes=2500000000
WHERE id=1;
UPDATE public.atlas_groq_limit_config
SET enabled=true, compliance_enabled=true, cooldown_until=NULL,
  provider_terms_reviewed_at=now(), provider_terms_evidence_ref='terms-fixture-001',
  retention_reviewed_at=now(), retention_evidence_ref='retention-fixture-001',
  verified_adult_policy_reviewed_at=now(), verified_adult_policy_evidence_ref='adult-fixture-001'
WHERE id=1;
INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1024,now()+interval '1 day','synthetic assurance fixture')
ON CONFLICT (model) DO UPDATE SET input_rate=EXCLUDED.input_rate,cached_rate=EXCLUDED.cached_rate,
  output_rate=EXCLUDED.output_rate,input_token_ceiling=EXCLUDED.input_token_ceiling,
  verified_until=EXCLUDED.verified_until,source=EXCLUDED.source;

SELECT ok(NOT has_table_privilege('authenticated','eligibility_private.adult_assurance_methods','SELECT'),'assurance-method registry is not client readable');
SELECT set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is(public.get_groq_eligibility()->>'status','eligible','reviewed independent assurance is surfaced only as a safe eligibility result');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT is(public.atlas_reserve_groq_request('a2000000-0000-4000-8000-000000000001','assurance-reserve',1,100,200,'free')->>'reserved','true','reviewed independent assurance passes the Groq reservation gate');
RESET ROLE;
SELECT ok(public.atlas_groq_dispatch_authorized((
  SELECT id FROM public.atlas_usage_requests
  WHERE user_id='a2000000-0000-4000-8000-000000000001' AND request_id='assurance-reserve'
)),'reviewed independent assurance passes the immediate dispatch recheck');
SELECT ok(eligibility_private.groq_verified_adult_for('a2000000-0000-4000-8000-000000000001'),'independent assurance requires a live reviewed method and opaque assertion');
UPDATE eligibility_private.adult_assurance_methods SET state='suspended' WHERE method='fixture_assurance';
SELECT ok(NOT eligibility_private.groq_verified_adult_for('a2000000-0000-4000-8000-000000000001'),'suspending a method revokes the independent assurance predicate');
SELECT ok(NOT public.atlas_groq_dispatch_authorized((
  SELECT id FROM public.atlas_usage_requests
  WHERE user_id='a2000000-0000-4000-8000-000000000001' AND request_id='assurance-reserve'
)),'suspension blocks a previously reserved dispatch');
SELECT is((SELECT count(*) FROM public.atlas_groq_rate_reservations WHERE request_uuid=(
  SELECT id FROM public.atlas_usage_requests
  WHERE user_id='a2000000-0000-4000-8000-000000000001' AND request_id='assurance-reserve'
)),0::bigint,'suspension releases the provider quota reservation');

SELECT * FROM finish();
ROLLBACK;
