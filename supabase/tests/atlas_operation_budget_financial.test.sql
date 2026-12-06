BEGIN;
SELECT plan(10);

INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('ef100000-0000-4000-8000-000000000022','00000000-0000-0000-0000-000000000000','authenticated','authenticated','operation-budget-fixture@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id)
VALUES ('ef100000-0000-4000-8000-000000000022');
SELECT public.atlas_grant_allowance(
  'ef100000-0000-4000-8000-000000000022','professional','operation-budget-fixture',
  now()+interval '30 days','subscription'
);
INSERT INTO eligibility_private.age_declarations(user_id,status)
VALUES ('ef100000-0000-4000-8000-000000000022','adult');
INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
VALUES ('ef100000-0000-4000-8000-000000000022','adult_18_plus','approved',now(),now()+interval '1 day','operation-budget-test-review');
INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1024,now()+interval '1 day','synthetic operation budget test only');
UPDATE public.atlas_groq_limit_config
SET enabled=true,compliance_enabled=true,
  provider_terms_reviewed_at=now(),provider_terms_evidence_ref='operation-budget-terms',
  retention_reviewed_at=now(),retention_evidence_ref='operation-budget-retention',
  verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='operation-budget-adult',
  requests_per_minute=28,requests_per_day=950,tokens_per_minute=7500,tokens_per_day=190000,
  account_requests_per_minute=4,account_requests_per_day=200,
  account_tokens_per_minute=5500,account_tokens_per_day=30000,cooldown_until=NULL
WHERE id=1;
UPDATE public.atlas_financial_controls
SET emergency_shutdown=false,individual_daily_budget_micro_kes=3000,
  global_daily_budget_micro_kes=2500000000
WHERE id=1;

SELECT is(
  public.atlas_reserve_groq_request(
    'ef100000-0000-4000-8000-000000000022','roadmap-at-daily-cap',2,2000,200,'free'
  )->>'reason',
  'spending_limit',
  'the 2,000-token roadmap reservation is denied when verified worst-case spend exceeds the existing daily cap'
);
SELECT is(
  public.atlas_reserve_groq_request(
    'ef100000-0000-4000-8000-000000000022','conversation-within-cap',2,700,200,'free'
  )->>'reserved',
  'true',
  'the smaller operation remains eligible within the same spending cap'
);
SELECT is((SELECT reserved_budget_micro_kes FROM public.atlas_usage_requests
  WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap'),
  1724::bigint,'the reserved financial budget includes the verified input ceiling and 700 output tokens');
SELECT is((SELECT output_token_ceiling FROM public.atlas_metering_snapshots
  WHERE request_uuid=(SELECT id FROM public.atlas_usage_requests
    WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap')),
  700,'the metering snapshot records the server completion allowance');
SELECT is((SELECT reserved_tokens FROM public.atlas_groq_rate_reservations
  WHERE request_uuid=(SELECT id FROM public.atlas_usage_requests
    WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap')),
  900,'provider quota reservation includes 200 verified input tokens plus the 700-token completion cap');
SELECT ok(public.atlas_groq_dispatch_authorized((SELECT id FROM public.atlas_usage_requests
  WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap')),
  'current independent adult review authorizes the synthetic settlement');
SELECT ok(public.atlas_record_groq_response_id((SELECT id FROM public.atlas_usage_requests
  WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap'),
  'operation-budget-response'),'the synthetic provider response ID is recorded');
SELECT is(public.atlas_settle_groq_metered_request(
  (SELECT id FROM public.atlas_usage_requests
    WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap'),
  true,200,0,8,3,'operation-budget-response')->>'status',
  'settled','verified output and reasoning settle through existing metering');
SELECT is((SELECT output_tokens FROM public.atlas_usage_requests
  WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap'),
  8,'reasoning remains included in the output count');
SELECT is((SELECT reasoning_tokens FROM public.atlas_usage_requests
  WHERE user_id='ef100000-0000-4000-8000-000000000022' AND request_id='conversation-within-cap'),
  3,'reasoning is audited as a subset and not added again');

SELECT * FROM finish();
ROLLBACK;
