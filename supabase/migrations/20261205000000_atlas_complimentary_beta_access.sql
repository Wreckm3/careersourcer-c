CREATE TABLE public.atlas_beta_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  granted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  credit_allowance integer NOT NULL CHECK (credit_allowance > 0),
  CHECK (expires_at > granted_at),
  CHECK (expires_at <= granted_at + interval '90 days')
);

CREATE TABLE public.atlas_beta_access_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('grant','extend','revoke','allowance')),
  created_at timestamptz NOT NULL DEFAULT now(),
  previous_expires_at timestamptz,
  expires_at timestamptz,
  previous_credit_allowance integer CHECK (previous_credit_allowance IS NULL OR previous_credit_allowance > 0),
  credit_allowance integer CHECK (credit_allowance IS NULL OR credit_allowance > 0),
  reason text
);

ALTER TABLE public.atlas_beta_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_beta_access_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_beta_access, public.atlas_beta_access_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.atlas_beta_access, public.atlas_beta_access_events TO service_role;

CREATE INDEX atlas_beta_access_expiry_idx ON public.atlas_beta_access(expires_at)
  WHERE revoked_at IS NULL;
CREATE INDEX atlas_beta_access_events_user_created_idx
  ON public.atlas_beta_access_events(user_id, created_at DESC);

CREATE FUNCTION public.has_beta_atlas_entitlement()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.atlas_beta_access AS beta
      WHERE beta.user_id = auth.uid()
        AND beta.revoked_at IS NULL
        AND beta.expires_at > pg_catalog.now()
        AND NOT EXISTS (
          SELECT 1 FROM public.founder_atlas_entitlements AS founder
          WHERE founder.user_id = auth.uid()
        )
        AND NOT public.has_role(auth.uid(), 'admin')
    );
$$;
REVOKE ALL ON FUNCTION public.has_beta_atlas_entitlement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_beta_atlas_entitlement() TO authenticated;

CREATE FUNCTION public.get_my_atlas_beta_entitlement()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE (
    SELECT pg_catalog.jsonb_build_object(
      'granted_at', beta.granted_at,
      'expires_at', beta.expires_at,
      'revoked_at', beta.revoked_at,
      'credit_allowance', beta.credit_allowance,
      'active', beta.revoked_at IS NULL AND beta.expires_at > pg_catalog.now()
        AND NOT EXISTS (
          SELECT 1 FROM public.founder_atlas_entitlements AS founder
          WHERE founder.user_id = auth.uid()
        )
        AND NOT public.has_role(auth.uid(), 'admin')
    )
    FROM public.atlas_beta_access AS beta
    WHERE beta.user_id = auth.uid()
  ) END;
$$;
REVOKE ALL ON FUNCTION public.get_my_atlas_beta_entitlement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_atlas_beta_entitlement() TO authenticated;

CREATE FUNCTION public.atlas_beta_access_search(_email_prefix text)
RETURNS TABLE(user_id uuid, email text, subscription_tier public.subscription_tier,
  has_beta_access boolean, is_founder boolean, is_admin boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  search_prefix text := pg_catalog.btrim(_email_prefix);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators AS operator WHERE operator.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF search_prefix IS NULL OR pg_catalog.length(search_prefix) < 3
     OR pg_catalog.length(search_prefix) > 254
     OR search_prefix ~ '[%_]' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'EMAIL_SEARCH_REQUIRES_3_TO_254_LITERAL_CHARACTERS';
  END IF;

  RETURN QUERY
  SELECT u.id, u.email::text, sub.tier,
    EXISTS (SELECT 1 FROM public.atlas_beta_access AS beta WHERE beta.user_id = u.id),
    EXISTS (SELECT 1 FROM public.founder_atlas_entitlements AS founder WHERE founder.user_id = u.id),
    public.has_role(u.id, 'admin')
  FROM auth.users AS u
  LEFT JOIN public.subscriptions AS sub ON sub.user_id = u.id
  WHERE u.email IS NOT NULL
    AND pg_catalog.lower(u.email) LIKE pg_catalog.lower(search_prefix) || '%'
  ORDER BY pg_catalog.lower(u.email)
  LIMIT 20;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_search(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_search(text) TO authenticated;

CREATE FUNCTION public.atlas_beta_access_list(_status text DEFAULT 'all')
RETURNS TABLE(user_id uuid, email text, access_status text, granted_at timestamptz,
  expires_at timestamptz, revoked_at timestamptz, credit_allowance integer,
  subscription_tier public.subscription_tier, settled_credits bigint,
  settled_cost_micro_kes text, request_count bigint, last_used_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators AS operator WHERE operator.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _status IS NULL OR _status NOT IN ('all','active','expired','revoked') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_BETA_ACCESS_STATUS';
  END IF;

  RETURN QUERY
  SELECT beta.user_id, u.email::text,
    CASE WHEN beta.revoked_at IS NOT NULL THEN 'revoked'
         WHEN beta.expires_at <= pg_catalog.now() THEN 'expired'
         ELSE 'active' END,
    beta.granted_at, beta.expires_at, beta.revoked_at, beta.credit_allowance, sub.tier,
    COALESCE(usage.settled_credits,0), COALESCE(usage.settled_cost_micro_kes,0)::text,
    COALESCE(usage.request_count,0), usage.last_used_at
  FROM public.atlas_beta_access AS beta
  JOIN auth.users AS u ON u.id = beta.user_id
  LEFT JOIN public.subscriptions AS sub ON sub.user_id = beta.user_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(sum(request.actual_credits) FILTER (WHERE request.status = 'settled'),0)::bigint AS settled_credits,
      COALESCE(sum(request.actual_budget_micro_kes) FILTER (WHERE request.status = 'settled'),0)::bigint AS settled_cost_micro_kes,
      count(*)::bigint AS request_count,
      max(COALESCE(request.settled_at,request.created_at)) AS last_used_at
    FROM public.atlas_usage_requests AS request
    WHERE request.user_id = beta.user_id AND request.created_at >= beta.granted_at
  ) AS usage ON true
  WHERE _status = 'all'
    OR (_status = 'active' AND beta.revoked_at IS NULL AND beta.expires_at > pg_catalog.now())
    OR (_status = 'expired' AND beta.revoked_at IS NULL AND beta.expires_at <= pg_catalog.now())
    OR (_status = 'revoked' AND beta.revoked_at IS NOT NULL)
  ORDER BY beta.granted_at DESC
  LIMIT 500;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_list(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_list(text) TO authenticated;

CREATE FUNCTION public.atlas_beta_access_grant(_user_id uuid, _credit_allowance integer DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  configured_allowance integer;
  granted_allowance integer;
  new_expires_at timestamptz;
  effective_now timestamptz;
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators WHERE user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _user_id IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id = _user_id) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_TARGET_USER_REQUIRED';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || _user_id::text, 0));
  effective_now := pg_catalog.clock_timestamp();
  IF EXISTS (SELECT 1 FROM public.founder_atlas_entitlements WHERE user_id = _user_id)
     OR public.has_role(_user_id, 'admin') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'FOUNDER_OR_ADMIN_CANNOT_RECEIVE_BETA_ACCESS';
  END IF;
  IF EXISTS (SELECT 1 FROM public.atlas_beta_access WHERE user_id = _user_id) THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'BETA_ACCESS_ALREADY_USED';
  END IF;

  SELECT monthly_credits INTO configured_allowance
  FROM public.atlas_allowance_config
  WHERE tier = 'elite' AND active
  ORDER BY config_version DESC LIMIT 1;
  IF configured_allowance IS NULL THEN
    RAISE EXCEPTION 'Atlas Pro allowance configuration unavailable';
  END IF;
  granted_allowance := COALESCE(_credit_allowance, configured_allowance);
  IF granted_allowance < 1 OR granted_allowance > configured_allowance THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_CREDIT_ALLOWANCE_OUT_OF_RANGE';
  END IF;

  new_expires_at := effective_now + interval '30 days';
  INSERT INTO public.atlas_beta_access(user_id,granted_by,granted_at,expires_at,credit_allowance)
  VALUES (_user_id,actor_id,effective_now,new_expires_at,granted_allowance);
  INSERT INTO public.atlas_beta_access_events(user_id,actor_user_id,action,created_at,expires_at,credit_allowance)
  VALUES (_user_id,actor_id,'grant',effective_now,new_expires_at,granted_allowance);
  RETURN pg_catalog.jsonb_build_object('expires_at',new_expires_at,'credit_allowance',granted_allowance);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_grant(uuid,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_grant(uuid,integer) TO authenticated;

CREATE FUNCTION public.atlas_beta_access_extend(_user_id uuid, _additional_days integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  beta public.atlas_beta_access%ROWTYPE;
  new_expires_at timestamptz;
  effective_now timestamptz;
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators WHERE user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _additional_days IS NULL OR _additional_days NOT BETWEEN 1 AND 30 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_EXTENSION_MUST_BE_1_TO_30_DAYS';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || _user_id::text, 0));
  effective_now := pg_catalog.clock_timestamp();
  SELECT * INTO beta FROM public.atlas_beta_access WHERE user_id = _user_id FOR UPDATE;
  IF NOT FOUND OR beta.revoked_at IS NOT NULL OR beta.expires_at <= effective_now THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_ACCESS_NOT_ACTIVE';
  END IF;
  new_expires_at := beta.expires_at + _additional_days * interval '1 day';
  IF new_expires_at > beta.granted_at + interval '90 days' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_ACCESS_MAXIMUM_90_DAYS';
  END IF;

  UPDATE public.atlas_beta_access SET expires_at = new_expires_at WHERE user_id = _user_id;
  INSERT INTO public.atlas_beta_access_events(user_id,actor_user_id,action,created_at,previous_expires_at,expires_at,credit_allowance)
  VALUES (_user_id,actor_id,'extend',effective_now,beta.expires_at,new_expires_at,beta.credit_allowance);
  RETURN pg_catalog.jsonb_build_object('expires_at',new_expires_at);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_extend(uuid,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_extend(uuid,integer) TO authenticated;

CREATE FUNCTION public.atlas_beta_access_set_allowance(_user_id uuid, _credit_allowance integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  beta public.atlas_beta_access%ROWTYPE;
  configured_allowance integer;
  effective_now timestamptz;
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators WHERE user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || _user_id::text, 0));
  effective_now := pg_catalog.clock_timestamp();
  SELECT * INTO beta FROM public.atlas_beta_access WHERE user_id = _user_id FOR UPDATE;
  IF NOT FOUND OR beta.revoked_at IS NOT NULL OR beta.expires_at <= effective_now THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_ACCESS_NOT_ACTIVE';
  END IF;
  SELECT monthly_credits INTO configured_allowance
  FROM public.atlas_allowance_config
  WHERE tier = 'elite' AND active
  ORDER BY config_version DESC LIMIT 1;
  IF configured_allowance IS NULL THEN
    RAISE EXCEPTION 'Atlas Pro allowance configuration unavailable';
  END IF;
  IF _credit_allowance IS NULL OR _credit_allowance NOT BETWEEN 1 AND configured_allowance THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_CREDIT_ALLOWANCE_OUT_OF_RANGE';
  END IF;

  UPDATE public.atlas_beta_access SET credit_allowance = _credit_allowance WHERE user_id = _user_id;
  INSERT INTO public.atlas_beta_access_events(user_id,actor_user_id,action,created_at,
    expires_at,previous_credit_allowance,credit_allowance)
  VALUES (_user_id,actor_id,'allowance',effective_now,beta.expires_at,beta.credit_allowance,_credit_allowance);
  RETURN pg_catalog.jsonb_build_object('credit_allowance',_credit_allowance);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_set_allowance(uuid,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_set_allowance(uuid,integer) TO authenticated;

CREATE FUNCTION public.atlas_beta_access_revoke(_user_id uuid, _reason text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  beta public.atlas_beta_access%ROWTYPE;
  effective_now timestamptz;
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators WHERE user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _reason IS NULL OR pg_catalog.length(pg_catalog.btrim(_reason)) NOT BETWEEN 5 AND 500 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_REVOCATION_REASON_REQUIRED';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || _user_id::text, 0));
  effective_now := pg_catalog.clock_timestamp();
  SELECT * INTO beta FROM public.atlas_beta_access WHERE user_id = _user_id FOR UPDATE;
  IF NOT FOUND OR beta.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_ACCESS_NOT_REVOCABLE';
  END IF;

  UPDATE public.atlas_beta_access SET revoked_at = effective_now WHERE user_id = _user_id;
  INSERT INTO public.atlas_beta_access_events(user_id,actor_user_id,action,created_at,
    previous_expires_at,expires_at,credit_allowance,reason)
  VALUES (_user_id,actor_id,'revoke',effective_now,beta.expires_at,beta.expires_at,beta.credit_allowance,pg_catalog.btrim(_reason));
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_revoke(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_revoke(uuid,text) TO authenticated;

CREATE FUNCTION public.atlas_beta_access_audit(_user_id uuid)
RETURNS TABLE(action text, actor_email text, created_at timestamptz,
  previous_expires_at timestamptz, expires_at timestamptz,
  previous_credit_allowance integer, credit_allowance integer, reason text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  RETURN QUERY
  SELECT event.action, actor.email::text, event.created_at, event.previous_expires_at,
    event.expires_at, event.previous_credit_allowance, event.credit_allowance, event.reason
  FROM public.atlas_beta_access_events AS event
  LEFT JOIN auth.users AS actor ON actor.id = event.actor_user_id
  WHERE event.user_id = _user_id
  ORDER BY event.created_at DESC
  LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_audit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_audit(uuid) TO authenticated;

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
      AND NOT public.has_role(account_id,'admin')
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
    beta_credit_allowance := LEAST(beta.credit_allowance,cfg.monthly_credits);
    IF has_subscription AND sub.tier <> 'free' AND sub.status IN ('active','trialing')
       AND sub.current_period_start IS NOT NULL AND sub.current_period_end > pg_catalog.clock_timestamp()
       AND sub.current_period_start <= pg_catalog.clock_timestamp() THEN
      utc_start := sub.current_period_start AT TIME ZONE 'UTC';
    ELSE
      utc_start := beta.granted_at AT TIME ZONE 'UTC';
    END IF;
  ELSIF has_subscription AND sub.tier <> 'free' AND sub.status IN ('active','trialing')
     AND sub.current_period_start IS NOT NULL AND sub.current_period_end IS NOT NULL
     AND sub.current_period_start <= pg_catalog.clock_timestamp() AND sub.current_period_end > pg_catalog.clock_timestamp() THEN
    v_tier := sub.tier;
    utc_start := sub.current_period_start AT TIME ZONE 'UTC';
  ELSE
    v_key := 'atlas:' || account_id::text || ':trial';
    v_renewal := pg_catalog.clock_timestamp();
  END IF;

  IF v_tier <> 'free' THEN
    month_index := (extract(year FROM utc_now)::integer - extract(year FROM utc_start)::integer) * 12
      + extract(month FROM utc_now)::integer - extract(month FROM utc_start)::integer;
    IF utc_now < utc_start + month_index * interval '1 month' THEN
      month_index := month_index - 1;
    END IF;
    cycle_start := utc_start + month_index * interval '1 month';
    v_key := 'atlas:' || account_id::text || ':' || pg_catalog.to_char(cycle_start,'YYYY-MM');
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
      (user_id,period_key,config_version,tier,flexible_granted,reserve_granted,grant_type)
    VALUES (account_id,v_key,cfg.config_version,v_tier,new_flexible,new_reserve,'subscription')
    ON CONFLICT (user_id,period_key,grant_type) DO UPDATE SET
      config_version=EXCLUDED.config_version,tier=EXCLUDED.tier,
      flexible_granted=EXCLUDED.flexible_granted,reserve_granted=EXCLUDED.reserve_granted;
  END IF;

  IF has_wallet AND wallet.period_key = v_key AND has_grant AND old_grant.tier = v_tier
     AND (NOT is_beta_tester OR old_grant.flexible_granted + old_grant.reserve_granted = beta_credit_allowance) THEN
    UPDATE public.atlas_credit_wallets SET renewal_at=v_renewal WHERE user_id=account_id;
  ELSE
    SELECT GREATEST(0, -COALESCE(sum(delta) FILTER (WHERE bucket='flexible'),0)),
           GREATEST(0, -COALESCE(sum(delta) FILTER (WHERE bucket='reserve'),0))
      INTO used_flexible, used_reserve
    FROM public.atlas_credit_ledger
    WHERE user_id=account_id AND period_key=v_key
      AND reference_type IN ('atlas_request','atlas_settlement','atlas_reconciliation');
    IF has_wallet AND wallet.period_key=v_key AND has_grant THEN
      used_flexible := GREATEST(used_flexible,old_grant.flexible_granted-wallet.flexible_balance);
      used_reserve := GREATEST(used_reserve,old_grant.reserve_granted-wallet.reserve_balance);
    END IF;
    INSERT INTO public.atlas_credit_wallets(user_id,period_key,flexible_balance,reserve_balance,renewal_at,essential_mode)
    VALUES(account_id,v_key,GREATEST(new_flexible-used_flexible,0)::integer,
      GREATEST(new_reserve-used_reserve,0)::integer,v_renewal,new_flexible<=used_flexible)
    ON CONFLICT(user_id) DO UPDATE SET period_key=EXCLUDED.period_key,
      flexible_balance=EXCLUDED.flexible_balance,reserve_balance=EXCLUDED.reserve_balance,
      renewal_at=EXCLUDED.renewal_at,essential_mode=EXCLUDED.essential_mode,updated_at=pg_catalog.now();
  END IF;

  INSERT INTO public.atlas_credit_ledger(user_id,period_key,bucket,delta,reason,reference_type,reference_id)
    VALUES(account_id,v_key,'flexible',new_flexible,'Atlas monthly allowance grant','atlas_allowance',v_key||':subscription')
    ON CONFLICT(reference_type,reference_id,bucket) DO NOTHING;
  IF new_reserve > 0 THEN
    INSERT INTO public.atlas_credit_ledger(user_id,period_key,bucket,delta,reason,reference_type,reference_id)
      VALUES(account_id,v_key,'reserve',new_reserve,'Atlas protected reserve grant','atlas_allowance',v_key||':reserve')
      ON CONFLICT(reference_type,reference_id,bucket) DO NOTHING;
  END IF;

  SELECT pg_catalog.jsonb_build_object('available',w.flexible_balance+w.reserve_balance+w.promotional_balance+w.purchased_balance,
    'flexible',w.flexible_balance,'reserve',w.reserve_balance,'promotional',w.promotional_balance,
    'purchased',w.purchased_balance,'renewal_at',w.renewal_at,'essential_mode',w.essential_mode,'period_key',w.period_key)
    INTO result FROM public.atlas_credit_wallets w WHERE w.user_id=account_id;
  RETURN COALESCE(result,'{}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_atlas_allowance() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_atlas_allowance() TO authenticated;

CREATE FUNCTION public.atlas_reserve_authorized_metered_request(
  _user_id uuid,
  _request_id text,
  _model text,
  _credits integer,
  _max_output integer,
  _required_tier public.subscription_tier
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  sub public.subscriptions%ROWTYPE;
  beta public.atlas_beta_access%ROWTYPE;
  has_subscription boolean := false;
  is_founder boolean := false;
  is_beta_tester boolean := false;
  effective_tier public.subscription_tier := 'free'::public.subscription_tier;
BEGIN
  IF _user_id IS NULL OR _required_tier IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ATLAS_ENTITLEMENT_REQUIRED';
  END IF;

  -- Serialize the final entitlement check with beta grant, renewal, revocation,
  -- and wallet provisioning so revoked access cannot pass a stale edge check.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || _user_id::text, 0));
  SELECT * INTO sub FROM public.subscriptions WHERE user_id = _user_id FOR SHARE;
  has_subscription := FOUND;
  PERFORM 1 FROM public.founder_atlas_entitlements WHERE user_id = _user_id FOR KEY SHARE;
  is_founder := FOUND;
  IF is_founder THEN
    effective_tier := 'elite';
  ELSE
    SELECT * INTO beta FROM public.atlas_beta_access
    WHERE user_id = _user_id FOR KEY SHARE;
    is_beta_tester := FOUND AND beta.revoked_at IS NULL
      AND beta.expires_at > pg_catalog.clock_timestamp()
      AND NOT public.has_role(_user_id,'admin');
    IF is_beta_tester THEN
      effective_tier := 'elite';
    ELSIF has_subscription AND sub.tier <> 'free'
       AND sub.status IN ('active','trialing')
       AND (sub.current_period_end IS NULL OR sub.current_period_end > pg_catalog.clock_timestamp()) THEN
      effective_tier := sub.tier;
    END IF;
  END IF;

  IF effective_tier < _required_tier THEN
    RETURN pg_catalog.jsonb_build_object('reserved',false,'reason','entitlement_required');
  END IF;

  RETURN public.atlas_reserve_metered_request(_user_id,_request_id,_model,_credits,_max_output);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reserve_authorized_metered_request(uuid,text,text,integer,integer,public.subscription_tier)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_reserve_authorized_metered_request(uuid,text,text,integer,integer,public.subscription_tier)
  TO service_role;
REVOKE EXECUTE ON FUNCTION public.atlas_reserve_metered_request(uuid,text,text,integer,integer) FROM service_role;
