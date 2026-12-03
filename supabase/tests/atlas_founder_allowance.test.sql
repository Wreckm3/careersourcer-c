BEGIN;
SELECT plan(24);

INSERT INTO auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
 ('de000000-0000-4000-8000-000000000098','00000000-0000-0000-0000-000000000000','authenticated','authenticated','founder-allowance-free@example.test','',now(),'{}','{}',now(),now()),
 ('de000000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','founder-allowance-paid@example.test','',now(),'{}','{}',now(),now()),
 ('de000000-0000-4000-8000-000000000100','00000000-0000-0000-0000-000000000000','authenticated','authenticated','founder-allowance-ordinary@example.test','',now(),'{}','{}',now(),now());

INSERT INTO public.founder_atlas_entitlements(user_id,granted_at)
VALUES
 ('de000000-0000-4000-8000-000000000098',(date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC'),
 ('de000000-0000-4000-8000-000000000099',(date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC');

INSERT INTO public.subscriptions(user_id,tier,status,provider,current_period_start,current_period_end,billing_interval,billing_interval_count)
VALUES
 ('de000000-0000-4000-8000-000000000099','builder','active','stripe',
   (date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC',
   (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '2 months') AT TIME ZONE 'UTC','month',3),
 ('de000000-0000-4000-8000-000000000100','builder','active','stripe',
   (date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month') AT TIME ZONE 'UTC',
   (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '2 months') AT TIME ZONE 'UTC','month',3);

SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000098',true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'verified Founder without a paid subscription receives configured Pro credits'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id='de000000-0000-4000-8000-000000000098'),
  'elite',
  'Founder grant is recorded at Pro tier'
);
SELECT is(
  (SELECT period_key FROM public.atlas_credit_wallets WHERE user_id='de000000-0000-4000-8000-000000000098'),
  'atlas:de000000-0000-4000-8000-000000000098:'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM'),
  'Founder allowance uses the current monthly cycle key'
);
SELECT is(
  (SELECT renewal_at FROM public.atlas_credit_wallets WHERE user_id='de000000-0000-4000-8000-000000000098'),
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC',
  'Founder renewal follows the monthly anniversary of the entitlement anchor'
);
SELECT is(
  (SELECT flexible_balance FROM public.atlas_credit_wallets WHERE user_id='de000000-0000-4000-8000-000000000098'),
  (SELECT (monthly_credits*flexible_percent)/100 FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'Founder flexible credits use the active Pro configuration'
);
SELECT is(
  (SELECT reserve_balance FROM public.atlas_credit_wallets WHERE user_id='de000000-0000-4000-8000-000000000098'),
  (SELECT monthly_credits-((monthly_credits*flexible_percent)/100) FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'Founder reserve credits use the active Pro configuration'
);
SELECT is(
  public.atlas_reserve_request('de000000-0000-4000-8000-000000000098','founder-allowance-spend','fixture',10,1)->>'reserved',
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
   WHERE user_id='de000000-0000-4000-8000-000000000098'
     AND period_key='atlas:de000000-0000-4000-8000-000000000098:'||to_char(now() AT TIME ZONE 'UTC','YYYY-MM')
     AND grant_type='subscription'),
  1,
  'Founder has one grant for the monthly period'
);

SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000099',true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='elite' AND active),
  'paid Founder receives configured Pro credits'
);
SELECT is(
  (SELECT renewal_at FROM public.atlas_credit_wallets WHERE user_id='de000000-0000-4000-8000-000000000099'),
  (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC',
  'paid Founder renewal uses the existing subscription cycle anchor'
);
SELECT is(
  (SELECT tier::text FROM public.subscriptions WHERE user_id='de000000-0000-4000-8000-000000000099'),
  'builder',
  'Founder allowance does not modify the paid subscription record'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id='de000000-0000-4000-8000-000000000099'),
  'elite',
  'paid Founder allowance is recorded as Pro for budget enforcement'
);

SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000100',true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='builder' AND active),
  'ordinary subscriber keeps the configured Basic allowance'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id='de000000-0000-4000-8000-000000000100'),
  'builder',
  'ordinary subscriber grant remains at the subscription tier'
);

DELETE FROM public.founder_atlas_entitlements WHERE user_id='de000000-0000-4000-8000-000000000098';
SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000098',true);
SELECT is(public.has_founder_atlas_entitlement(),false,'Founder verification returns false after revocation');
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='free' AND active),
  'revoked Founder returns to the ordinary lifetime free allowance'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id='de000000-0000-4000-8000-000000000098' AND period_key LIKE '%:trial'),
  'free',
  'revocation provisions no future Founder-tier grant'
);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='free' AND active),
  'repeated requests after revocation do not restore Founder credits'
);

DELETE FROM public.founder_atlas_entitlements WHERE user_id='de000000-0000-4000-8000-000000000099';
SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000099',true);
SELECT is(
  public.ensure_atlas_allowance()->>'available',
  (SELECT monthly_credits::text FROM public.atlas_allowance_config WHERE tier='builder' AND active),
  'revoked paid Founder returns to the existing paid allowance'
);
SELECT is(
  (SELECT tier::text FROM public.atlas_allowance_grants WHERE user_id='de000000-0000-4000-8000-000000000099'),
  'builder',
  'revocation removes Pro tier from the current paid-period grant'
);
SELECT is(
  (SELECT tier::text FROM public.subscriptions WHERE user_id='de000000-0000-4000-8000-000000000099'),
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
