BEGIN;
SELECT plan(28);
SELECT set_config('test.beta_pilot_operator_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pilot_free_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pilot_tester_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pilot_paid_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pilot_founder_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pilot_admin_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pilot_pro_allowance',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='elite' AND active LIMIT 1),true);

INSERT INTO auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
 (current_setting('test.beta_pilot_operator_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-operator@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_pilot_free_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-free@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_pilot_tester_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-tester@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_pilot_paid_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-paid@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_pilot_founder_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-founder@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_pilot_admin_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-admin@example.test','',now(),'{}','{}',now(),now());

INSERT INTO public.subscriptions(user_id,tier,status,provider,current_period_start,current_period_end,billing_interval,billing_interval_count)
VALUES (current_setting('test.beta_pilot_paid_id')::uuid,'builder','active','stripe',
  (date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC',
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '2 months') AT TIME ZONE 'UTC','month',3)
ON CONFLICT (user_id) DO UPDATE SET
  tier=EXCLUDED.tier,status=EXCLUDED.status,provider=EXCLUDED.provider,
  current_period_start=EXCLUDED.current_period_start,current_period_end=EXCLUDED.current_period_end,
  billing_interval=EXCLUDED.billing_interval,billing_interval_count=EXCLUDED.billing_interval_count;
INSERT INTO public.founder_atlas_entitlements(user_id)
VALUES (current_setting('test.beta_pilot_operator_id')::uuid),
       (current_setting('test.beta_pilot_founder_id')::uuid);
INSERT INTO public.atlas_founder_operators(user_id)
VALUES (current_setting('test.beta_pilot_operator_id')::uuid);
INSERT INTO public.user_roles(user_id,role)
VALUES (current_setting('test.beta_pilot_admin_id')::uuid,'admin');

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_beta_pilot_status(),true,'Freemium migration defaults public Atlas access to closed');
SELECT is(public.atlas_can_generate(),true,'Founder operator keeps existing access while the public pilot is closed');
RESET ROLE;
SELECT ok(EXISTS (SELECT 1 FROM public.atlas_beta_pilot_events WHERE actor_user_id IS NULL AND closed_pilot), 'migration safety closure is recorded without a browser actor');
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_beta_pilot_status(),true,'Founder operator can verify closed-pilot status');
SELECT is((SELECT count(*)::integer FROM public.atlas_beta_access_search('pilot-free@example.test')),1,
  'operator search returns an exact registered email match');
SELECT is((SELECT count(*)::integer FROM public.atlas_beta_access_search('pilot-free@example.t')),0,
  'email search does not return prefix matches');
SELECT is((SELECT count(*)::integer FROM public.atlas_beta_access_search('PILOT-FREE@EXAMPLE.TEST')),1,
  'exact email search is case insensitive');
SELECT throws_ok($$ SELECT * FROM public.atlas_beta_access_search('pilot-free') $$,
  '22023','VALID_EMAIL_REQUIRED','search rejects partial email values');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_free_id'),true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.atlas_beta_pilot_status() $$,'42501','ATLAS_OPERATOR_REQUIRED',
  'ordinary user cannot inspect the pilot setting');
SELECT throws_ok($$ SELECT public.atlas_beta_pilot_set_closed(false) $$,'42501','ATLAS_OPERATOR_REQUIRED',
  'ordinary user cannot change the pilot setting');
SELECT throws_ok(format('SELECT * FROM public.atlas_beta_access_audit(%L::uuid)',
  current_setting('test.beta_pilot_tester_id')),'42501','ATLAS_OPERATOR_REQUIRED',
  'ordinary user cannot read another tester audit history');
SELECT is(public.atlas_can_generate(),false,'uninvited free account is blocked while closed pilot is enabled');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_pilot_free_id')::uuid,
  'closed-pilot-free-request','unpriced-beta-model',1,10,'free')->>'reason','closed_pilot',
  'reservation boundary blocks uninvited free account before pricing or spend');

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is((public.atlas_beta_access_grant(current_setting('test.beta_pilot_tester_id')::uuid,NULL)->>'credit_allowance')::integer,
  current_setting('test.beta_pilot_pro_allowance')::integer,
  'authorized tester is granted configured Pro allowance without checkout');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_tester_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_can_generate(),true,'active beta tester remains eligible in closed-pilot mode');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_pilot_tester_id')::uuid,
  'closed-pilot-tester-request','unpriced-beta-model',1,10,'elite')->>'reason','pricing_unavailable',
  'active beta tester passes the Pro reservation guard and still requires verified pricing');

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_paid_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_can_generate(),true,'paid subscriber keeps generation access in closed-pilot mode');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_pilot_paid_id')::uuid,
  'closed-pilot-paid-request','unpriced-beta-model',1,10,'builder')->>'reason','pricing_unavailable',
  'paid subscriber keeps the underlying Builder entitlement');
SELECT is((SELECT tier::text FROM public.subscriptions WHERE user_id=current_setting('test.beta_pilot_paid_id')::uuid),
  'builder','pilot access controls do not alter the paid subscription record');

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_founder_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_can_generate(),true,'Founder keeps generation access in closed-pilot mode');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_pilot_founder_id')::uuid,
  'closed-pilot-founder-request','unpriced-beta-model',1,10,'elite')->>'reason','pricing_unavailable',
  'Founder keeps the existing Pro reservation entitlement');

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_admin_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_can_generate(),false,'admin role alone does not grant pilot or Founder access');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_beta_pilot_settings','SELECT')
  AND NOT has_table_privilege('authenticated','public.atlas_beta_pilot_events','SELECT'),
  'pilot settings and audit records are not directly readable by users');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_beta_pilot_set_closed(false),false,'Founder operator can disable closed-pilot mode');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_pilot_free_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_can_generate(),true,'free account follows normal generation rules after pilot mode is disabled');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_pilot_free_id')::uuid,
  'open-pilot-free-request','unpriced-beta-model',1,10,'free')->>'reason','pricing_unavailable',
  'open-pilot free account proceeds to the existing verified-pricing guard');
SELECT is((SELECT count(*)::integer FROM public.atlas_beta_pilot_events),2,
  'pilot activation and rollback are recorded in the audit log');
SELECT is((SELECT count(DISTINCT actor_user_id)::integer FROM public.atlas_beta_pilot_events),1,
  'pilot setting audit records the authorized operator');
SELECT * FROM finish();
ROLLBACK;
