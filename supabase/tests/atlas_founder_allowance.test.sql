BEGIN;
SELECT plan(24);
SELECT set_config('test.founder_allowance_free_id',gen_random_uuid()::text,true);
SELECT set_config('test.founder_allowance_paid_id',gen_random_uuid()::text,true);
SELECT set_config('test.founder_allowance_ordinary_id',gen_random_uuid()::text,true);

INSERT INTO auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
 (current_setting('test.founder_allowance_free_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',current_setting('test.founder_allowance_free_id')||'@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.founder_allowance_paid_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',current_setting('test.founder_allowance_paid_id')||'@example.test','',now(),'{}','{}',now(),now()),
 (current_setting('test.founder_allowance_ordinary_id')::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',current_setting('test.founder_allowance_ordinary_id')||'@example.test','',now(),'{}','{}',now(),now());

INSERT INTO public.founder_atlas_entitlements(user_id,granted_at)
VALUES
 (current_setting('test.founder_allowance_free_id')::uuid,(date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC'),
 (current_setting('test.founder_allowance_paid_id')::uuid,(date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC');

INSERT INTO public.subscriptions(user_id,tier,status,provider,current_period_start,current_period_end,billing_interval,billing_interval_count)
VALUES
 (current_setting('test.founder_allowance_paid_id')::uuid,'builder','active','stripe',
   (date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC',
   (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '2 months') AT TIME ZONE 'UTC','month',3),
 (current_setting('test.founder_allowance_ordinary_id')::uuid,'builder','active','stripe',
   (date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC',
   (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '2 months') AT TIME ZONE 'UTC','month',3)
ON CONFLICT (user_id) DO UPDATE SET
  tier=EXCLUDED.tier,status=EXCLUDED.status,provider=EXCLUDED.provider,
  current_period_start=EXCLUDED.current_period_start,current_period_end=EXCLUDED.current_period_end,
  billing_interval=EXCLUDED.billing_interval,billing_interval_count=EXCLUDED.billing_interval_count;

SELECT set_config('request.jwt.claim.sub',current_setting('test.founder_allowance_free_id'),true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'verified Founder without a paid subscription receives configured Pro credits'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid),
  'elite',
  'Founder grant is recorded at Pro tier'
);
SELECT is(
  (SELECT period_key FROM public.atlas_credit_wallets WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid),
  'atlas:'||current_setting('test.founder_allowance_free_id')||':'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM'),
  'Founder allowance uses the current monthly cycle key'
);
SELECT is(
  (SELECT renewal_at FROM public.atlas_credit_wallets WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid),
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC',
  'Founder renewal follows the monthly anniversary of the entitlement anchor'
);
SELECT is(
  (SELECT flexible_balance FROM public.atlas_credit_wallets WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid),
  (SELECT (monthly_credits*flexible_percent)/100 FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'Founder flexible credits use the active Pro configuration'
);
SELECT is(
  (SELECT reserve_balance FROM public.atlas_credit_wallets WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid),
  (SELECT monthly_credits-((monthly_credits*flexible_percent)/100) FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'Founder reserve credits use the active Pro configuration'
);
SELECT is(
  public.atlas_reserve_request(current_setting('test.founder_allowance_free_id')::uuid,'founder-allowance-spend','fixture',10,1)->>'reserved',
  'true',
  'Founder credits remain spendable through the existing reservation path'
);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT (monthly_credits-10)::text FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'repeated provisioning preserves spent credits'
);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT (monthly_credits-10)::text FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'repeated requests do not top up the Founder wallet'
);
SELECT is(
  (SELECT count(*)::integer FROM public.atlas_allowance_grants
   WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid
     AND period_key='atlas:'||current_setting('test.founder_allowance_free_id')||':'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM')
     AND grant_type='subscription'),
  1,
  'Founder has one grant for the monthly period'
);

SELECT set_config('request.jwt.claim.sub',current_setting('test.founder_allowance_paid_id'),true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'paid Founder receives configured Pro credits'
);
SELECT is(
  (SELECT renewal_at FROM public.atlas_credit_wallets WHERE user_id=current_setting('test.founder_allowance_paid_id')::uuid),
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC',
  'paid Founder renewal uses the existing subscription cycle anchor'
);
SELECT is(
  (SELECT tier::text FROM public.subscriptions WHERE user_id=current_setting('test.founder_allowance_paid_id')::uuid),
  'builder',
  'Founder allowance does not modify the paid subscription record'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id=current_setting('test.founder_allowance_paid_id')::uuid),
  'elite',
  'paid Founder allowance is recorded as Pro for budget enforcement'
);

SELECT set_config('request.jwt.claim.sub',current_setting('test.founder_allowance_ordinary_id'),true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='builder' AND active),
  'ordinary subscriber keeps the configured Basic allowance'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id=current_setting('test.founder_allowance_ordinary_id')::uuid),
  'builder',
  'ordinary subscriber grant remains at the subscription tier'
);

DELETE FROM public.founder_atlas_entitlements WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid;
SELECT set_config('request.jwt.claim.sub',current_setting('test.founder_allowance_free_id'),true);
SELECT is(public.has_founder_atlas_entitlement(),false,'Founder verification returns false after revocation');
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='free' AND active),
  'revoked Founder returns to the ordinary monthly free allowance'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id=current_setting('test.founder_allowance_free_id')::uuid AND period_key LIKE '%:free:' || to_char(now() AT TIME ZONE 'UTC','YYYY-MM')),
  'free',
  'revocation provisions no future Founder-tier grant'
);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='free' AND active),
  'repeated requests after revocation do not restore Founder credits'
);

DELETE FROM public.founder_atlas_entitlements WHERE user_id=current_setting('test.founder_allowance_paid_id')::uuid;
SELECT set_config('request.jwt.claim.sub',current_setting('test.founder_allowance_paid_id'),true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='builder' AND active),
  'revoked paid Founder returns to the existing paid allowance'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id=current_setting('test.founder_allowance_paid_id')::uuid),
  'builder',
  'revocation removes Pro tier from the current paid-period grant'
);
SELECT is(
  (SELECT tier::text FROM public.subscriptions WHERE user_id=current_setting('test.founder_allowance_paid_id')::uuid),
  'builder',
  'revocation preserves the underlying paid subscription'
);

SELECT ok(
  NOT has_function_privilege('anon','public.ensure_atlas_allowance()','EXECUTE')
  AND has_function_privilege('authenticated','public.ensure_atlas_allowance()','EXECUTE'),
  'allowance provisioning remains authenticated-only'
);
SELECT * FROM finish();
ROLLBACK;
