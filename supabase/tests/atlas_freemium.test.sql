BEGIN;
SELECT plan(17);

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('de000000-0000-4000-8000-000000000098', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'freemium-fixture@example.test', '', now(), '{}', '{}', now(), now());

SET LOCAL TIME ZONE 'Pacific/Kiritimati';
UPDATE public.atlas_financial_controls
SET emergency_shutdown = false,
    individual_daily_budget_micro_kes = 1000000000,
    global_daily_budget_micro_kes = 2500000000,
    global_monthly_budget_micro_kes = 500000000
WHERE id = 1;

SELECT is((SELECT global_monthly_budget_micro_kes FROM public.atlas_financial_controls WHERE id = 1), 500000000::bigint, 'global monthly ceiling defaults to KSh 500 in micro-KES');
SELECT is((SELECT closed_pilot FROM public.atlas_beta_pilot_settings WHERE setting_id = 'atlas'), true, 'Freemium leaves public Atlas access closed pending verification');
SELECT is((SELECT monthly_credits FROM public.atlas_allowance_config WHERE tier = 'free' AND active), 100, 'active free config grants 100 monthly credits');
SELECT is((SELECT flexible_percent FROM public.atlas_allowance_config WHERE tier = 'free' AND active), 100, 'free credits are entirely flexible');
SELECT is((SELECT max_api_budget_kes FROM public.atlas_allowance_config WHERE tier = 'free' AND active), 10, 'free config has a KSh 10 learner monthly allowance');

SELECT set_config('request.jwt.claim.sub', 'de000000-0000-4000-8000-000000000098', true);
SELECT is(public.ensure_atlas_allowance()->>'available', '100', 'free account receives the recurring monthly allowance');
SELECT is(public.ensure_atlas_allowance()->>'period_key', 'atlas:de000000-0000-4000-8000-000000000098:free:' || to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), 'free period key is a UTC calendar month');
SELECT is((public.ensure_atlas_allowance()->>'renewal_at')::timestamptz, (date_trunc('month', now() AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC', 'free renewal is the next UTC month even in another session timezone');

UPDATE public.atlas_credit_wallets
SET period_key = 'atlas:de000000-0000-4000-8000-000000000098:free:' || to_char((now() AT TIME ZONE 'UTC') - interval '1 month', 'YYYY-MM'),
    flexible_balance = 17,
    reserve_balance = 0
WHERE user_id = 'de000000-0000-4000-8000-000000000098';
SELECT is(public.ensure_atlas_allowance()->>'period_key', 'atlas:de000000-0000-4000-8000-000000000098:free:' || to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), 'a stale free wallet rolls into the current UTC period');
SELECT is(public.ensure_atlas_allowance()->>'available', '100', 'rollover provisions the current free period exactly once');

SELECT is(public.atlas_reserve_request('de000000-0000-4000-8000-000000000098', 'free-spent', 'fixture', 5, 1)->>'reserved', 'true', 'free credits can be reserved only within existing financial controls');
SELECT is(public.ensure_atlas_allowance()->>'available', '95', 'same-period allowance call does not top up spent credits');

UPDATE public.atlas_financial_controls SET global_monthly_budget_micro_kes = 1 WHERE id = 1;
SELECT is(public.atlas_reserve_request('de000000-0000-4000-8000-000000000098', 'monthly-block', 'fixture', 1, 1)->>'budget_window', 'monthly', 'global monthly cap blocks before a wallet change');
SELECT is(public.ensure_atlas_allowance()->>'available', '95', 'monthly-cap denial leaves the wallet unchanged');
SELECT ok(NOT EXISTS (SELECT 1 FROM public.atlas_usage_requests WHERE user_id = 'de000000-0000-4000-8000-000000000098' AND request_id = 'monthly-block'), 'monthly-cap denial creates no reservation');

UPDATE public.atlas_financial_controls SET global_monthly_budget_micro_kes = 21 WHERE id = 1;
INSERT INTO public.atlas_usage_requests(request_id, user_id, period_key, model, status, reserved_credits, reserved_budget_micro_kes, actual_credits, actual_budget_micro_kes, created_at)
VALUES ('older-uncertain', 'de000000-0000-4000-8000-000000000098', 'fixture', 'fixture', 'uncertain', 1, 10, 1, 9, (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 second');
INSERT INTO public.atlas_usage_requests(request_id, user_id, period_key, model, status, reserved_credits, reserved_budget_micro_kes, actual_credits, actual_budget_micro_kes, created_at, settled_at)
VALUES ('settled-after-rollover', 'de000000-0000-4000-8000-000000000098', 'fixture', 'fixture', 'settled', 1, 10, 1, 10, (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 second', now());
SELECT is(public.atlas_reserve_request('de000000-0000-4000-8000-000000000098', 'cross-month-block', 'fixture', 1, 1)->>'budget_window', 'monthly', 'older uncertain and newly settled cross-month costs remain committed');
SELECT ok(NOT EXISTS (SELECT 1 FROM public.atlas_usage_requests WHERE user_id = 'de000000-0000-4000-8000-000000000098' AND request_id = 'cross-month-block'), 'cross-month monthly-cap denial creates no reservation');

SELECT * FROM finish();
ROLLBACK;
