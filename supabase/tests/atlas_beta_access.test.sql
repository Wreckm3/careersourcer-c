BEGIN;
SELECT plan(54);
-- Test entitlement rules independently of the pilot gate.
UPDATE public.atlas_beta_pilot_settings SET closed_pilot=false WHERE setting_id='atlas';
SELECT set_config('test.beta_operator_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_free_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_paid_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_expired_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_admin_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_ordinary_id',gen_random_uuid()::text,true);
SELECT set_config('test.beta_pro_allowance',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='elite' AND active LIMIT 1),true);
SELECT set_config('test.beta_builder_allowance',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='builder' AND active LIMIT 1),true);
SELECT set_config('test.beta_free_allowance',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='free' AND active LIMIT 1),true);

INSERT INTO auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
 (current_setting('test.beta_operator_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta-operator@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_free_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta-free@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_paid_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta-paid@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_expired_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta-expired@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_admin_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta-admin@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.beta_ordinary_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta-ordinary@example.test','',now(),'{}','{}',now(),now());

INSERT INTO public.subscriptions(user_id,tier,status,provider,current_period_start,current_period_end,billing_interval,billing_interval_count)
VALUES (current_setting('test.beta_paid_id')::uuid,'builder','active','stripe',
  (date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC',
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '2 months') AT TIME ZONE 'UTC','month',3)
ON CONFLICT (user_id) DO UPDATE SET
  tier=EXCLUDED.tier,status=EXCLUDED.status,provider=EXCLUDED.provider,
  current_period_start=EXCLUDED.current_period_start,current_period_end=EXCLUDED.current_period_end,
  billing_interval=EXCLUDED.billing_interval,billing_interval_count=EXCLUDED.billing_interval_count;

SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_paid_id')::uuid,
  'paid-without-beta-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'entitlement_required','ordinary paid subscription cannot reserve a Pro-only request');

INSERT INTO public.user_roles(user_id,role)
VALUES (current_setting('test.beta_admin_id')::uuid,'admin');
INSERT INTO public.founder_atlas_entitlements(user_id)
VALUES (current_setting('test.beta_operator_id')::uuid);
INSERT INTO public.atlas_founder_operators(user_id)
VALUES (current_setting('test.beta_operator_id')::uuid);

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_ordinary_id'),true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT * FROM public.atlas_beta_access_search('bet') $$,'42501','ATLAS_OPERATOR_REQUIRED','non-operator cannot search accounts');
SELECT throws_ok($$ SELECT public.atlas_beta_access_grant(current_setting('test.beta_free_id')::uuid,100) $$,'42501','ATLAS_OPERATOR_REQUIRED','non-operator cannot grant access');
SELECT throws_ok($$ SELECT * FROM public.atlas_beta_access_list('all') $$,'42501','ATLAS_OPERATOR_REQUIRED','non-operator cannot read tester list');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_beta_access','SELECT')
  AND NOT has_table_privilege('authenticated','public.atlas_beta_access_events','SELECT')
  AND NOT has_function_privilege('anon','public.atlas_beta_access_grant(uuid,integer)','EXECUTE'),
  'beta records remain private and anonymous users cannot grant access');
SELECT is(public.has_beta_atlas_entitlement(),false,'ordinary account has no beta Pro access');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::integer FROM public.atlas_beta_access_search('beta-free@example.test')),1,'operator can search registered users by exact email');
SELECT is((public.atlas_beta_access_grant(current_setting('test.beta_free_id')::uuid,NULL)->>'credit_allowance')::integer,
  current_setting('test.beta_pro_allowance')::integer,
  'grant defaults to the active bounded Pro allowance');
RESET ROLE;
SELECT ok((SELECT expires_at BETWEEN granted_at+interval '29 days' AND granted_at+interval '31 days'
  FROM public.atlas_beta_access WHERE user_id=current_setting('test.beta_free_id')::uuid),
  'new beta access expires after 30 days');
SELECT is((SELECT tier::text FROM public.subscriptions WHERE user_id=current_setting('test.beta_free_id')::uuid),
  'free','grant preserves the existing free subscription');
SELECT is((SELECT count(*)::integer FROM public.founder_atlas_entitlements
  WHERE user_id=current_setting('test.beta_free_id')::uuid),0,'beta grant does not create Founder entitlement');
SELECT is((SELECT count(*)::integer FROM public.atlas_founder_operators
  WHERE user_id=current_setting('test.beta_free_id')::uuid),0,'beta grant does not create operator privilege');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_free_id'),true);
SELECT is(public.has_beta_atlas_entitlement(),true,'active beta entitlement is server verified');
SELECT is((public.get_my_atlas_beta_entitlement()->>'active')::boolean,true,'tester can see only their own active expiry');
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,
  current_setting('test.beta_pro_allowance')::integer,
  'beta tester receives configured Pro credits');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_free_id')::uuid,
  'beta-current-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'pricing_unavailable','active beta passes entitlement guard but still requires verified pricing');
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,
  current_setting('test.beta_pro_allowance')::integer,
  'repeated provisioning does not top up the beta wallet');
SELECT is((SELECT count(*)::integer FROM public.atlas_allowance_grants
  WHERE user_id=current_setting('test.beta_free_id')::uuid AND tier='elite' AND grant_type='subscription'),1,
  'beta allowance is represented by one period grant');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.atlas_beta_access_grant(current_setting('test.beta_free_id')::uuid,100) $$,
  '23505','BETA_ACCESS_ALREADY_USED','duplicate beta grant is rejected');
SELECT is((public.atlas_beta_access_set_allowance(current_setting('test.beta_free_id')::uuid,100)->>'credit_allowance')::integer,
  100,'operator can set a bounded tester allowance');
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_free_id'),true);
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,100,'custom allowance is applied without adding a second grant');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.atlas_beta_access_set_allowance(current_setting('test.beta_free_id')::uuid,
  current_setting('test.beta_pro_allowance')::integer+1) $$,
  '22023','BETA_CREDIT_ALLOWANCE_OUT_OF_RANGE','allowance above configured Pro cap is rejected');
SELECT is((public.atlas_beta_access_extend(current_setting('test.beta_free_id')::uuid,30)->>'expires_at') IS NOT NULL,
  true,'operator can extend an active trial by up to 30 days');
SELECT is((public.atlas_beta_access_extend(current_setting('test.beta_free_id')::uuid,30)->>'expires_at') IS NOT NULL,
  true,'operator can extend again within the 90-day lifetime cap');
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_free_id'),true);
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,100,
  'extending access does not reset or top up the current allowance');
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
RESET ROLE;
SELECT is((SELECT count(*)::integer FROM public.atlas_allowance_grants
  WHERE user_id=current_setting('test.beta_free_id')::uuid AND tier='elite' AND grant_type='subscription'),1,
  'extending access keeps allowance provisioning idempotent');
SELECT ok((SELECT expires_at <= granted_at+interval '90 days'
  FROM public.atlas_beta_access WHERE user_id=current_setting('test.beta_free_id')::uuid),
  'cumulative extension never exceeds 90 days');
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.atlas_beta_access_extend(current_setting('test.beta_free_id')::uuid,1) $$,
  '22023','BETA_ACCESS_MAXIMUM_90_DAYS','additional extension beyond the lifetime cap is rejected');
SELECT throws_ok($$ SELECT public.atlas_beta_access_revoke(current_setting('test.beta_free_id')::uuid,'no') $$,
  '22023','BETA_REVOCATION_REASON_REQUIRED','revocation requires an audit reason');
SELECT is(public.atlas_beta_access_revoke(current_setting('test.beta_free_id')::uuid,'Requested by operator'),true,
  'operator can revoke access with a reason');
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_free_id'),true);
SELECT is(public.has_beta_atlas_entitlement(),false,'revocation immediately removes beta authorization');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_free_id')::uuid,
  'beta-revoked-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'entitlement_required','revoked beta access is blocked at reservation time');
SET LOCAL ROLE authenticated;
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,
  current_setting('test.beta_free_allowance')::integer,
  'revoked beta account returns to its underlying free allowance');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT access_status FROM public.atlas_beta_access_list('revoked')
  WHERE user_id=current_setting('test.beta_free_id')::uuid),'revoked','revoked entitlement remains visible in operator list');
SELECT is((SELECT count(*)::integer FROM public.atlas_beta_access_audit(current_setting('test.beta_free_id')::uuid)),5,
  'grant, allowance, extensions and revocation are audited');
SELECT is((public.atlas_beta_access_grant(current_setting('test.beta_paid_id')::uuid,40)->>'credit_allowance')::integer,
  40,'paid subscriber can receive a bounded beta allowance');
RESET ROLE;
SELECT is((SELECT tier::text FROM public.subscriptions WHERE user_id=current_setting('test.beta_paid_id')::uuid),
  'builder','grant preserves an existing paid subscription');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_paid_id'),true);
SELECT is(public.has_beta_atlas_entitlement(),true,'paid beta tester receives server-verified access');
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,40,'paid beta tester receives the configured custom allowance');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_paid_id')::uuid,
  'paid-beta-current-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'pricing_unavailable','active paid beta passes the Pro guard but still requires verified pricing');
SELECT is((SELECT renewal_at FROM public.atlas_credit_wallets WHERE user_id=current_setting('test.beta_paid_id')::uuid),
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC',
  'paid beta allowance uses the underlying monthly renewal anchor');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_beta_access_revoke(current_setting('test.beta_paid_id')::uuid,'Trial completed'),true,
  'paid beta access can be revoked');
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_paid_id'),true);
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,
  current_setting('test.beta_builder_allowance')::integer,
  'revoked paid beta account returns to its configured paid allowance');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_paid_id')::uuid,
  'paid-beta-revoked-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'entitlement_required','revoked paid beta cannot retain Pro request authorization');
SELECT is((SELECT tier::text FROM public.subscriptions WHERE user_id=current_setting('test.beta_paid_id')::uuid),
  'builder','revocation preserves the underlying paid subscription');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is((public.atlas_beta_access_grant(current_setting('test.beta_expired_id')::uuid,25)->>'credit_allowance')::integer,
  25,'operator can set another bounded allowance');
RESET ROLE;
UPDATE public.atlas_beta_access
SET granted_at=pg_catalog.clock_timestamp()-interval '31 days',
    expires_at=pg_catalog.clock_timestamp()-interval '1 second'
WHERE user_id=current_setting('test.beta_expired_id')::uuid;
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_expired_id'),true);
SET LOCAL ROLE authenticated;
SELECT is(public.has_beta_atlas_entitlement(),false,'expired beta entitlement no longer authorizes Pro');
RESET ROLE;
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_expired_id')::uuid,
  'beta-expired-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'entitlement_required','expired beta access is blocked at reservation time');
SET LOCAL ROLE authenticated;
SELECT is((public.ensure_atlas_allowance()->>'available')::integer,
  current_setting('test.beta_free_allowance')::integer,
  'expired beta account returns to ordinary free allowance');
RESET ROLE;

SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_operator_id'),true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT access_status FROM public.atlas_beta_access_list('expired')
  WHERE user_id=current_setting('test.beta_expired_id')::uuid),'expired','operator can inspect expired beta access');
SELECT throws_ok($$ SELECT public.atlas_beta_access_grant(current_setting('test.beta_admin_id')::uuid,100) $$,
  '22023','FOUNDER_OR_ADMIN_CANNOT_RECEIVE_BETA_ACCESS','administrators cannot be granted beta access');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub',current_setting('test.beta_admin_id'),true);
SELECT is(public.atlas_reserve_authorized_metered_request(current_setting('test.beta_admin_id')::uuid,
  'beta-admin-authorization','unpriced-beta-model',1,10,'elite')->>'reason',
  'entitlement_required','administrator role alone does not grant beta Pro request access');
SELECT is(public.has_beta_atlas_entitlement(),false,'beta access cannot elevate the operator or grant administrative access');
SELECT ok(has_function_privilege('service_role',
  'public.atlas_reserve_authorized_metered_request(uuid,text,text,integer,integer,public.subscription_tier)','EXECUTE')
  AND NOT has_function_privilege('service_role','public.atlas_reserve_metered_request(uuid,text,text,integer,integer)','EXECUTE'),
  'server requests use the entitlement-checked reservation entry point');
SELECT * FROM finish();
ROLLBACK;
