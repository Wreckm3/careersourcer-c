CREATE TABLE public.atlas_beta_pilot_settings (
  setting_id text PRIMARY KEY CHECK (setting_id = 'atlas'),
  closed_pilot boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.atlas_beta_pilot_settings(setting_id,closed_pilot)
VALUES ('atlas',false);

CREATE TABLE public.atlas_beta_pilot_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_pilot boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.atlas_beta_pilot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_beta_pilot_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_beta_pilot_settings, public.atlas_beta_pilot_events
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.atlas_beta_pilot_settings, public.atlas_beta_pilot_events TO service_role;

CREATE FUNCTION public.atlas_beta_pilot_status()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  pilot_is_closed boolean;
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators AS operator WHERE operator.user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;

  SELECT COALESCE((
    SELECT setting.closed_pilot
    FROM public.atlas_beta_pilot_settings AS setting
    WHERE setting.setting_id = 'atlas'
  ),true) INTO pilot_is_closed;
  RETURN pilot_is_closed;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_pilot_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_pilot_status() TO authenticated;

CREATE FUNCTION public.atlas_beta_pilot_set_closed(_closed boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  previous_state boolean;
  changed_at timestamptz;
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators AS operator WHERE operator.user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _closed IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'CLOSED_PILOT_STATE_REQUIRED';
  END IF;

  SELECT setting.closed_pilot INTO previous_state
  FROM public.atlas_beta_pilot_settings AS setting
  WHERE setting.setting_id = 'atlas'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Atlas beta pilot setting is unavailable';
  END IF;

  IF previous_state IS DISTINCT FROM _closed THEN
    changed_at := pg_catalog.clock_timestamp();
    UPDATE public.atlas_beta_pilot_settings
    SET closed_pilot = _closed, updated_at = changed_at, updated_by = actor_id
    WHERE setting_id = 'atlas';
    INSERT INTO public.atlas_beta_pilot_events(actor_user_id,closed_pilot,created_at)
    VALUES (actor_id,_closed,changed_at);
  END IF;
  RETURN _closed;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_pilot_set_closed(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_pilot_set_closed(boolean) TO authenticated;

CREATE FUNCTION public.atlas_can_generate()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  account_id uuid := auth.uid();
  pilot_is_closed boolean;
BEGIN
  IF account_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT COALESCE((
    SELECT setting.closed_pilot
    FROM public.atlas_beta_pilot_settings AS setting
    WHERE setting.setting_id = 'atlas'
  ),true) INTO pilot_is_closed;
  IF NOT pilot_is_closed THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.founder_atlas_entitlements AS founder
    WHERE founder.user_id = account_id
  ) OR EXISTS (
    SELECT 1 FROM public.atlas_beta_access AS beta
    WHERE beta.user_id = account_id
      AND beta.revoked_at IS NULL
      AND beta.expires_at > pg_catalog.clock_timestamp()
      AND NOT public.has_role(account_id,'admin')
  ) OR EXISTS (
    SELECT 1 FROM public.subscriptions AS sub
    WHERE sub.user_id = account_id
      AND sub.tier <> 'free'
      AND sub.status IN ('active','trialing')
      AND (sub.current_period_end IS NULL OR sub.current_period_end > pg_catalog.clock_timestamp())
  ) THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_can_generate() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_can_generate() TO authenticated;

CREATE OR REPLACE FUNCTION public.atlas_beta_access_search(_email_prefix text)
RETURNS TABLE(user_id uuid, email text, subscription_tier public.subscription_tier,
  has_beta_access boolean, is_founder boolean, is_admin boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  search_email text := pg_catalog.btrim(_email_prefix);
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators AS operator WHERE operator.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF search_email IS NULL OR pg_catalog.length(search_email) NOT BETWEEN 5 AND 254
     OR search_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'VALID_EMAIL_REQUIRED';
  END IF;

  RETURN QUERY
  SELECT u.id, u.email::text, sub.tier,
    EXISTS (SELECT 1 FROM public.atlas_beta_access AS beta WHERE beta.user_id = u.id),
    EXISTS (SELECT 1 FROM public.founder_atlas_entitlements AS founder WHERE founder.user_id = u.id),
    public.has_role(u.id, 'admin')
  FROM auth.users AS u
  LEFT JOIN public.subscriptions AS sub ON sub.user_id = u.id
  WHERE u.email IS NOT NULL AND pg_catalog.lower(u.email) = pg_catalog.lower(search_email)
  ORDER BY pg_catalog.lower(u.email)
  LIMIT 1;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_beta_access_search(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_beta_access_search(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.atlas_reserve_authorized_metered_request(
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
  pilot_is_closed boolean;
  effective_tier public.subscription_tier := 'free'::public.subscription_tier;
BEGIN
  IF _user_id IS NULL OR _required_tier IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ATLAS_ENTITLEMENT_REQUIRED';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || _user_id::text, 0));
  SELECT COALESCE((
    SELECT setting.closed_pilot
    FROM public.atlas_beta_pilot_settings AS setting
    WHERE setting.setting_id = 'atlas'
  ),true) INTO pilot_is_closed;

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

  IF pilot_is_closed AND effective_tier = 'free'::public.subscription_tier THEN
    RETURN pg_catalog.jsonb_build_object('reserved',false,'reason','closed_pilot');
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
