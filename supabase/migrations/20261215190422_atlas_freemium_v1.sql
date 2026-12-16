-- Atlas Freemium V1
--
-- This migration does not enable payment, change providers, age assurance, or
-- operator authorization. It does make the public/free launch gate fail closed:
-- the existing Founder pilot control is still the only way to open it later.

BEGIN;

-- Freemium must not turn public Atlas access on as a side effect of a schema
-- deploy. Paid, Founder, and invited beta users retain their existing server
-- entitlements while this gate is closed. The NULL actor makes it clear this
-- was a migration safety action rather than a browser-controlled change.
ALTER TABLE public.atlas_beta_pilot_settings
  ALTER COLUMN closed_pilot SET DEFAULT true;

WITH changed AS (
  UPDATE public.atlas_beta_pilot_settings
  SET closed_pilot = true,
      updated_at = pg_catalog.clock_timestamp(),
      updated_by = NULL
  WHERE setting_id = 'atlas'
    AND closed_pilot IS DISTINCT FROM true
  RETURNING closed_pilot, updated_at
)
INSERT INTO public.atlas_beta_pilot_events(actor_user_id, closed_pilot, created_at)
SELECT NULL, closed_pilot, updated_at
FROM changed;

ALTER TABLE public.atlas_financial_controls
  ADD COLUMN global_monthly_budget_micro_kes bigint NOT NULL DEFAULT 500000000
  CHECK (global_monthly_budget_micro_kes > 0);

-- Version the free allowance rather than rewriting historical trial grants.
-- Existing paid, Founder, and beta paths continue to select their own active
-- tier configuration and are unchanged below.
DO $config$
DECLARE
  next_version integer;
BEGIN
  LOCK TABLE public.atlas_allowance_config IN SHARE ROW EXCLUSIVE MODE;

  IF (SELECT count(*) FROM public.atlas_allowance_config WHERE tier = 'free' AND active) <> 1 THEN
    RAISE EXCEPTION 'Unexpected free Atlas allowance configuration; review before applying Freemium V1';
  END IF;

  SELECT max(config_version) + 1 INTO next_version FROM public.atlas_allowance_config;
  UPDATE public.atlas_allowance_config
  SET active = false
  WHERE tier = 'free' AND active;

  INSERT INTO public.atlas_allowance_config
    (config_version, tier, monthly_credits, flexible_percent, max_api_budget_kes, active)
  VALUES (next_version, 'free', 100, 100, 10, true);
END;
$config$;

-- Free access is provisioned as a UTC calendar-month allowance. This retains
-- the existing distinct paths for paid subscriptions, Founder entitlements,
-- beta grants, wallet locks, purchase credits, and ledger reconciliation.
CREATE OR REPLACE FUNCTION public.ensure_atlas_allowance()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account_id uuid := auth.uid();
  sub public.subscriptions%ROWTYPE;
  wallet public.atlas_credit_wallets%ROWTYPE;
  old_grant public.atlas_allowance_grants%ROWTYPE;
  cfg public.atlas_allowance_config%ROWTYPE;
  founder_granted_at timestamptz;
  beta public.atlas_beta_access%ROWTYPE;
  is_founder boolean := false;
  is_beta_tester boolean := false;
  has_subscription boolean := false;
  v_tier public.subscription_tier := 'free'::public.subscription_tier;
  v_key text;
  v_renewal timestamptz;
  utc_now timestamp;
  utc_start timestamp;
  cycle_start timestamp;
  month_index integer;
  beta_credit_allowance integer;
  new_flexible integer;
  new_reserve integer;
  used_flexible bigint := 0;
  used_reserve bigint := 0;
  has_wallet boolean;
  has_grant boolean;
  result jsonb;
BEGIN
  IF account_id IS NULL THEN RAISE EXCEPTION 'Atlas allowance requires authentication'; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || account_id::text, 0));
  SELECT * INTO sub FROM public.subscriptions WHERE user_id = account_id FOR UPDATE;
  has_subscription := FOUND;
  SELECT entitlement.granted_at INTO founder_granted_at
  FROM public.founder_atlas_entitlements AS entitlement
  WHERE entitlement.user_id = account_id
  FOR KEY SHARE;
  is_founder := FOUND;
  IF NOT is_founder THEN
    SELECT * INTO beta FROM public.atlas_beta_access AS entitlement
    WHERE entitlement.user_id = account_id AND entitlement.revoked_at IS NULL
      AND entitlement.expires_at > pg_catalog.clock_timestamp()
      AND NOT public.has_role(account_id, 'admin')
    FOR KEY SHARE;
    is_beta_tester := FOUND AND NOT EXISTS (
      SELECT 1 FROM public.founder_atlas_entitlements WHERE user_id = account_id
    );
  END IF;
  utc_now := pg_catalog.clock_timestamp() AT TIME ZONE 'UTC';

  IF is_founder THEN
    v_tier := 'elite';
    IF sub.current_period_start IS NOT NULL AND sub.current_period_start <= pg_catalog.clock_timestamp() THEN
      utc_start := sub.current_period_start AT TIME ZONE 'UTC';
    ELSE
      SELECT granted_at INTO founder_granted_at FROM public.founder_atlas_entitlements WHERE user_id = account_id;
      utc_start := founder_granted_at AT TIME ZONE 'UTC';
    END IF;
  ELSIF is_beta_tester THEN
    v_tier := 'elite';
    SELECT * INTO cfg FROM public.atlas_allowance_config WHERE tier = 'elite' AND active;
    IF NOT FOUND THEN RAISE EXCEPTION 'Atlas allowance configuration unavailable'; END IF;
    beta_credit_allowance := LEAST(beta.credit_allowance, cfg.monthly_credits);
    IF has_subscription AND sub.tier <> 'free' AND sub.status IN ('active', 'trialing')
       AND sub.current_period_start IS NOT NULL AND sub.current_period_end > pg_catalog.clock_timestamp()
       AND sub.current_period_start <= pg_catalog.clock_timestamp() THEN
      utc_start := sub.current_period_start AT TIME ZONE 'UTC';
    ELSE
      utc_start := beta.granted_at AT TIME ZONE 'UTC';
    END IF;
  ELSIF has_subscription AND sub.tier <> 'free' AND sub.status IN ('active', 'trialing')
     AND sub.current_period_start IS NOT NULL AND sub.current_period_end IS NOT NULL
     AND sub.current_period_start <= pg_catalog.clock_timestamp() AND sub.current_period_end > pg_catalog.clock_timestamp() THEN
    v_tier := sub.tier;
    utc_start := sub.current_period_start AT TIME ZONE 'UTC';
  ELSE
    v_key := 'atlas:' || account_id::text || ':free:' || pg_catalog.to_char(utc_now, 'YYYY-MM');
    v_renewal := (pg_catalog.date_trunc('month', utc_now) + interval '1 month') AT TIME ZONE 'UTC';
  END IF;

  IF v_tier <> 'free' THEN
    month_index := (extract(year FROM utc_now)::integer - extract(year FROM utc_start)::integer) * 12
      + extract(month FROM utc_now)::integer - extract(month FROM utc_start)::integer;
    IF utc_now < utc_start + month_index * interval '1 month' THEN
      month_index := month_index - 1;
    END IF;
    cycle_start := utc_start + month_index * interval '1 month';
    v_key := 'atlas:' || account_id::text || ':' || pg_catalog.to_char(cycle_start, 'YYYY-MM');
    IF is_beta_tester OR is_founder THEN
      v_renewal := (utc_start + (month_index + 1) * interval '1 month') AT TIME ZONE 'UTC';
    ELSE
      v_renewal := LEAST(sub.current_period_end,
        (utc_start + (month_index + 1) * interval '1 month') AT TIME ZONE 'UTC');
    END IF;
  END IF;

  SELECT * INTO old_grant FROM public.atlas_allowance_grants
    WHERE user_id = account_id AND period_key = v_key AND grant_type = 'subscription' FOR UPDATE;
  has_grant := FOUND;
  SELECT * INTO wallet FROM public.atlas_credit_wallets WHERE user_id = account_id FOR UPDATE;
  has_wallet := FOUND;

  IF has_grant AND old_grant.tier = v_tier
     AND (NOT is_beta_tester OR old_grant.flexible_granted + old_grant.reserve_granted = beta_credit_allowance) THEN
    new_flexible := old_grant.flexible_granted;
    new_reserve := old_grant.reserve_granted;
  ELSE
    IF NOT is_beta_tester THEN
      SELECT * INTO cfg FROM public.atlas_allowance_config WHERE tier = v_tier AND active;
      IF NOT FOUND THEN RAISE EXCEPTION 'Atlas allowance configuration unavailable'; END IF;
    END IF;
    new_flexible := CASE WHEN v_tier = 'free' THEN cfg.monthly_credits
      WHEN is_beta_tester THEN (beta_credit_allowance * cfg.flexible_percent) / 100
      ELSE (cfg.monthly_credits * cfg.flexible_percent) / 100 END;
    new_reserve := CASE WHEN is_beta_tester THEN beta_credit_allowance - new_flexible
      ELSE cfg.monthly_credits - new_flexible END;
    INSERT INTO public.atlas_allowance_grants
      (user_id, period_key, config_version, tier, flexible_granted, reserve_granted, grant_type)
    VALUES (account_id, v_key, cfg.config_version, v_tier, new_flexible, new_reserve, 'subscription')
    ON CONFLICT (user_id, period_key, grant_type) DO UPDATE SET
      config_version = EXCLUDED.config_version, tier = EXCLUDED.tier,
      flexible_granted = EXCLUDED.flexible_granted, reserve_granted = EXCLUDED.reserve_granted;
  END IF;

  IF has_wallet AND wallet.period_key = v_key AND has_grant AND old_grant.tier = v_tier
     AND (NOT is_beta_tester OR old_grant.flexible_granted + old_grant.reserve_granted = beta_credit_allowance) THEN
    UPDATE public.atlas_credit_wallets SET renewal_at = v_renewal WHERE user_id = account_id;
  ELSE
    SELECT GREATEST(0, -COALESCE(sum(delta) FILTER (WHERE bucket = 'flexible'), 0)),
           GREATEST(0, -COALESCE(sum(delta) FILTER (WHERE bucket = 'reserve'), 0))
      INTO used_flexible, used_reserve
    FROM public.atlas_credit_ledger
    WHERE user_id = account_id AND period_key = v_key
      AND reference_type IN ('atlas_request', 'atlas_settlement', 'atlas_reconciliation');
    IF has_wallet AND wallet.period_key = v_key AND has_grant THEN
      used_flexible := GREATEST(used_flexible, old_grant.flexible_granted - wallet.flexible_balance);
      used_reserve := GREATEST(used_reserve, old_grant.reserve_granted - wallet.reserve_balance);
    END IF;
    INSERT INTO public.atlas_credit_wallets(user_id, period_key, flexible_balance, reserve_balance, renewal_at, essential_mode)
    VALUES(account_id, v_key, GREATEST(new_flexible - used_flexible, 0)::integer,
      GREATEST(new_reserve - used_reserve, 0)::integer, v_renewal, new_flexible <= used_flexible)
    ON CONFLICT(user_id) DO UPDATE SET period_key = EXCLUDED.period_key,
      flexible_balance = EXCLUDED.flexible_balance, reserve_balance = EXCLUDED.reserve_balance,
      renewal_at = EXCLUDED.renewal_at, essential_mode = EXCLUDED.essential_mode, updated_at = pg_catalog.now();
  END IF;

  INSERT INTO public.atlas_credit_ledger(user_id, period_key, bucket, delta, reason, reference_type, reference_id)
    VALUES(account_id, v_key, 'flexible', new_flexible, 'Atlas monthly allowance grant', 'atlas_allowance', v_key || ':subscription')
    ON CONFLICT(reference_type, reference_id, bucket) DO NOTHING;
  IF new_reserve > 0 THEN
    INSERT INTO public.atlas_credit_ledger(user_id, period_key, bucket, delta, reason, reference_type, reference_id)
      VALUES(account_id, v_key, 'reserve', new_reserve, 'Atlas protected reserve grant', 'atlas_allowance', v_key || ':reserve')
      ON CONFLICT(reference_type, reference_id, bucket) DO NOTHING;
  END IF;

  SELECT jsonb_build_object('available', w.flexible_balance + w.reserve_balance + w.promotional_balance + w.purchased_balance,
    'flexible', w.flexible_balance, 'reserve', w.reserve_balance, 'promotional', w.promotional_balance,
    'purchased', w.purchased_balance, 'renewal_at', w.renewal_at, 'essential_mode', w.essential_mode, 'period_key', w.period_key)
    INTO result FROM public.atlas_credit_wallets w WHERE w.user_id = account_id;
  RETURN COALESCE(result, '{}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_atlas_allowance() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_atlas_allowance() TO authenticated;

-- All provider routes ultimately reserve through this function. The financial
-- controls row is deliberately locked before the monthly total is observed,
-- serializing the global check across accounts and providers.
CREATE OR REPLACE FUNCTION public.atlas_reserve_request(
  _user_id uuid,
  _request_id text,
  _model text,
  _worst_case_credits integer,
  _worst_case_budget_micro_kes bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  account_id uuid := _user_id;
  wallet public.atlas_credit_wallets%ROWTYPE;
  existing_request public.atlas_usage_requests%ROWTYPE;
  controls public.atlas_financial_controls%ROWTYPE;
  individual_spend bigint;
  global_spend bigint;
  global_month_spend numeric;
  month_start_utc timestamptz := pg_catalog.date_trunc('month', pg_catalog.now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  available integer;
BEGIN
  IF account_id IS NULL OR NULLIF(_request_id, '') IS NULL
     OR NULLIF(_model, '') IS NULL
     OR _worst_case_credits <= 0 OR _worst_case_budget_micro_kes <= 0 THEN
    RAISE EXCEPTION 'Invalid Atlas reservation';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || account_id::text, 0));
  SELECT * INTO existing_request FROM public.atlas_usage_requests
    WHERE user_id = account_id AND request_id = _request_id FOR UPDATE;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'reserved', existing_request.status = 'reserved',
      'request_uuid', existing_request.id,
      'reserved_credits', existing_request.reserved_credits,
      'reserved_budget_micro_kes', existing_request.reserved_budget_micro_kes,
      'duplicate', true
    );
  END IF;

  SELECT * INTO controls FROM public.atlas_financial_controls WHERE id = 1 FOR UPDATE;
  IF NOT FOUND OR controls.emergency_shutdown THEN
    RETURN jsonb_build_object('reserved', false, 'reason', 'generation_unavailable');
  END IF;

  -- Count this UTC calendar month and any unresolved request from an older
  -- period. For uncertain requests, hold the higher of its reservation and
  -- reported actual amount so settlement cannot create cap headroom.
  SELECT COALESCE(sum(CASE
    WHEN status = 'reserved' THEN reserved_budget_micro_kes
    WHEN status = 'uncertain' THEN GREATEST(reserved_budget_micro_kes, actual_budget_micro_kes)
    ELSE actual_budget_micro_kes
  END), 0)
  INTO global_month_spend
  FROM public.atlas_usage_requests
  WHERE status IN ('reserved', 'uncertain')
    OR created_at >= month_start_utc
    OR settled_at >= month_start_utc;

  IF global_month_spend + _worst_case_budget_micro_kes > controls.global_monthly_budget_micro_kes THEN
    RETURN jsonb_build_object('reserved', false, 'reason', 'spending_limit', 'budget_window', 'monthly');
  END IF;

  SELECT COALESCE(sum(
    CASE WHEN status = 'reserved' THEN reserved_budget_micro_kes ELSE actual_budget_micro_kes END
  ), 0) INTO individual_spend
    FROM public.atlas_usage_requests
    WHERE user_id = account_id
      AND created_at >= pg_catalog.date_trunc('day', pg_catalog.now());
  SELECT COALESCE(sum(
    CASE WHEN status = 'reserved' THEN reserved_budget_micro_kes ELSE actual_budget_micro_kes END
  ), 0) INTO global_spend
    FROM public.atlas_usage_requests
    WHERE created_at >= pg_catalog.date_trunc('day', pg_catalog.now());

  IF individual_spend + _worst_case_budget_micro_kes > controls.individual_daily_budget_micro_kes
     OR global_spend + _worst_case_budget_micro_kes > controls.global_daily_budget_micro_kes THEN
    RETURN jsonb_build_object('reserved', false, 'reason', 'spending_limit');
  END IF;

  SELECT * INTO wallet FROM public.atlas_credit_wallets
    WHERE user_id = account_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('reserved', false, 'reason', 'wallet_unavailable');
  END IF;
  IF wallet.flexible_balance = 0 AND wallet.reserve_balance > 0 THEN
    UPDATE public.atlas_credit_wallets
      SET essential_mode = true, updated_at = pg_catalog.now()
      WHERE user_id = account_id;
    wallet.essential_mode := true;
  END IF;
  IF wallet.flexible_balance = 0 AND _worst_case_credits > 4 THEN
    RETURN jsonb_build_object('reserved', false, 'reason', 'reserve_pacing');
  END IF;
  available := wallet.flexible_balance + wallet.reserve_balance + wallet.purchased_balance + wallet.promotional_balance;
  IF available < _worst_case_credits THEN
    RETURN jsonb_build_object(
      'reserved', false,
      'reason', 'insufficient_credits',
      'available', available
    );
  END IF;

  INSERT INTO public.atlas_usage_requests
    (request_id, user_id, period_key, model, status, reserved_credits, reserved_budget_micro_kes,
     reserved_promotional, reserved_purchased, reserved_flexible, reserved_reserve)
  VALUES (_request_id, account_id, wallet.period_key, _model, 'reserved',
          _worst_case_credits, _worst_case_budget_micro_kes,
          LEAST(_worst_case_credits, wallet.promotional_balance),
          LEAST(GREATEST(_worst_case_credits - wallet.promotional_balance, 0), wallet.purchased_balance),
          LEAST(GREATEST(_worst_case_credits - wallet.promotional_balance - wallet.purchased_balance, 0),
                wallet.flexible_balance),
          LEAST(GREATEST(_worst_case_credits - wallet.promotional_balance -
                         wallet.purchased_balance - wallet.flexible_balance, 0),
                wallet.reserve_balance))
  RETURNING * INTO existing_request;

  UPDATE public.atlas_credit_wallets
  SET promotional_balance = GREATEST(promotional_balance -
        LEAST(_worst_case_credits, promotional_balance), 0),
      purchased_balance = GREATEST(purchased_balance -
        LEAST(GREATEST(_worst_case_credits - promotional_balance, 0), purchased_balance), 0),
      flexible_balance = GREATEST(flexible_balance -
        LEAST(GREATEST(_worst_case_credits - promotional_balance - purchased_balance, 0),
              flexible_balance), 0),
      reserve_balance = GREATEST(reserve_balance -
        LEAST(GREATEST(_worst_case_credits - promotional_balance -
                       purchased_balance - flexible_balance, 0), reserve_balance), 0),
      essential_mode = (
        flexible_balance -
        LEAST(GREATEST(_worst_case_credits - promotional_balance - purchased_balance, 0),
              flexible_balance) = 0
      )
  WHERE user_id = account_id AND period_key = wallet.period_key;

  INSERT INTO public.atlas_credit_ledger
    (user_id, period_key, bucket, delta, reason, reference_type, reference_id)
  VALUES
    (account_id, wallet.period_key, 'promotional',
     -LEAST(_worst_case_credits, wallet.promotional_balance),
     'Atlas request reservation', 'atlas_request', existing_request.id::text),
    (account_id, wallet.period_key, 'purchased',
     -LEAST(GREATEST(_worst_case_credits - wallet.promotional_balance, 0),
            wallet.purchased_balance),
     'Atlas request reservation', 'atlas_request', existing_request.id::text),
    (account_id, wallet.period_key, 'flexible',
     -LEAST(GREATEST(_worst_case_credits - wallet.promotional_balance -
                     wallet.purchased_balance, 0), wallet.flexible_balance),
     'Atlas request reservation', 'atlas_request', existing_request.id::text),
    (account_id, wallet.period_key, 'reserve',
     -LEAST(GREATEST(_worst_case_credits - wallet.promotional_balance -
                     wallet.purchased_balance - wallet.flexible_balance, 0),
            wallet.reserve_balance),
     'Atlas request reservation', 'atlas_request', existing_request.id::text)
  ON CONFLICT (reference_type, reference_id, bucket) DO NOTHING;

  RETURN jsonb_build_object(
    'reserved', true,
    'request_uuid', existing_request.id,
    'reserved_credits', _worst_case_credits,
    'reserved_budget_micro_kes', _worst_case_budget_micro_kes,
    'essential_mode', wallet.essential_mode
  );
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reserve_request(uuid, text, text, integer, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_reserve_request(uuid, text, text, integer, bigint)
  TO service_role;

-- Expose the same monthly accounting boundary to authorised Founder operators.
CREATE OR REPLACE FUNCTION public.atlas_founder_control_snapshot()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  controls public.atlas_financial_controls%ROWTYPE;
  usage_summary jsonb;
  day_start timestamptz := date_trunc('day', now());
  month_start timestamptz := date_trunc('month', now());
  month_start_utc timestamptz := pg_catalog.date_trunc('month', pg_catalog.now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  global_month_committed numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  SELECT * INTO controls FROM public.atlas_financial_controls WHERE id = 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Atlas financial controls unavailable'; END IF;

  SELECT jsonb_build_object(
    'daily_accounted_micro_kes', COALESCE(sum(CASE WHEN status = 'reserved' THEN reserved_budget_micro_kes ELSE actual_budget_micro_kes END) FILTER (WHERE created_at >= day_start), 0)::text,
    'monthly_accounted_micro_kes', COALESCE(sum(CASE WHEN status = 'reserved' THEN reserved_budget_micro_kes ELSE actual_budget_micro_kes END) FILTER (WHERE created_at >= month_start), 0)::text,
    'monthly_settled_estimate_micro_kes', COALESCE(sum(actual_budget_micro_kes) FILTER (WHERE created_at >= month_start AND status = 'settled'), 0)::text,
    'monthly_priced_micro_kes', COALESCE(sum(actual_budget_micro_kes) FILTER (WHERE created_at >= month_start AND status = 'settled' AND reconciliation IN ('provider_usage_priced', 'provider_usage_overrun')), 0)::text,
    'monthly_legacy_estimate_micro_kes', COALESCE(sum(actual_budget_micro_kes) FILTER (WHERE created_at >= month_start AND status = 'settled' AND reconciliation NOT IN ('provider_usage_priced', 'provider_usage_overrun')), 0)::text,
    'monthly_overrun_count', count(*) FILTER (WHERE created_at >= month_start AND reconciliation = 'provider_usage_overrun'),
    'outstanding_micro_kes', COALESCE(sum(CASE WHEN status = 'reserved' THEN reserved_budget_micro_kes ELSE GREATEST(reserved_budget_micro_kes, actual_budget_micro_kes) END) FILTER (WHERE status IN ('reserved', 'uncertain')), 0)::text,
    'reserved_count', count(*) FILTER (WHERE status = 'reserved'),
    'uncertain_count', count(*) FILTER (WHERE status = 'uncertain'),
    'monthly_requests', count(*) FILTER (WHERE created_at >= month_start),
    'monthly_failed_count', count(*) FILTER (WHERE created_at >= month_start AND status = 'failed'),
    'monthly_settled_credits', COALESCE(sum(actual_credits) FILTER (WHERE created_at >= month_start AND status = 'settled'), 0)::text
  ) INTO usage_summary
  FROM public.atlas_usage_requests
  WHERE created_at >= month_start OR status IN ('reserved', 'uncertain');

  SELECT COALESCE(sum(CASE
    WHEN status = 'reserved' THEN reserved_budget_micro_kes
    WHEN status = 'uncertain' THEN GREATEST(reserved_budget_micro_kes, actual_budget_micro_kes)
    ELSE actual_budget_micro_kes
  END), 0)
  INTO global_month_committed
  FROM public.atlas_usage_requests
  WHERE status IN ('reserved', 'uncertain')
    OR created_at >= month_start_utc
    OR settled_at >= month_start_utc;

  RETURN usage_summary || jsonb_build_object(
    'emergency_shutdown', controls.emergency_shutdown,
    'global_daily_budget_micro_kes', controls.global_daily_budget_micro_kes::text,
    'individual_daily_budget_micro_kes', controls.individual_daily_budget_micro_kes::text,
    'global_monthly_budget_micro_kes', controls.global_monthly_budget_micro_kes::text,
    'global_monthly_committed_micro_kes', global_month_committed::text,
    'timezone', current_setting('TimeZone'),
    'captured_at', now(),
    'last_pause_at', (SELECT max(created_at) FROM public.atlas_founder_control_events WHERE action = 'pause_generation')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_founder_control_snapshot() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_founder_control_snapshot() TO authenticated;

COMMIT;
