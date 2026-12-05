-- Groq remains opt-in even after a key is configured.  Pricing, provider
-- terms, retention controls and an adult-only eligibility policy must all be
-- recorded by a founder operator before this additional gate can be opened.
-- `enabled` is deliberately separate and continues to default to false.
ALTER TABLE public.atlas_groq_limit_config
  ADD COLUMN IF NOT EXISTS compliance_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS provider_terms_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_terms_evidence_ref text,
  ADD COLUMN IF NOT EXISTS retention_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS retention_evidence_ref text,
  ADD COLUMN IF NOT EXISTS verified_adult_policy_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_adult_policy_evidence_ref text;

ALTER TABLE public.atlas_groq_limit_config
  ADD CONSTRAINT atlas_groq_terms_review_pair_check CHECK (
    (provider_terms_reviewed_at IS NULL) = (provider_terms_evidence_ref IS NULL)
  ),
  ADD CONSTRAINT atlas_groq_retention_review_pair_check CHECK (
    (retention_reviewed_at IS NULL) = (retention_evidence_ref IS NULL)
  ),
  ADD CONSTRAINT atlas_groq_verified_adult_review_pair_check CHECK (
    (verified_adult_policy_reviewed_at IS NULL) = (verified_adult_policy_evidence_ref IS NULL)
  );

-- Per-account ceilings are intentionally stricter than the organization
-- ceilings by default.  The reservation function compares both sets while it
-- holds the singleton configuration lock, so concurrent accounts cannot spend
-- through an account or provider limit.
ALTER TABLE public.atlas_groq_limit_config
  ADD COLUMN IF NOT EXISTS account_requests_per_minute integer NOT NULL DEFAULT 4
    CHECK (account_requests_per_minute BETWEEN 1 AND 30),
  ADD COLUMN IF NOT EXISTS account_requests_per_day integer NOT NULL DEFAULT 200
    CHECK (account_requests_per_day BETWEEN 1 AND 1000),
  ADD COLUMN IF NOT EXISTS account_tokens_per_minute integer NOT NULL DEFAULT 2000
    CHECK (account_tokens_per_minute BETWEEN 1 AND 8000),
  ADD COLUMN IF NOT EXISTS account_tokens_per_day integer NOT NULL DEFAULT 50000
    CHECK (account_tokens_per_day BETWEEN 1 AND 200000);

CREATE TABLE public.atlas_groq_compliance_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('activated', 'deactivated')),
  provider_terms_evidence_ref text,
  retention_evidence_ref text,
  verified_adult_policy_evidence_ref text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE public.atlas_groq_compliance_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_groq_compliance_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.atlas_groq_compliance_events TO service_role;

-- Founder operators can record a compliance review, but this function does
-- not enable generation itself.  A privileged, separately audited rollout
-- must still turn on the existing `enabled` flag after verified pricing is in
-- place.  Evidence references are opaque records/ticket IDs, never prompts,
-- learner data, credentials, or a legal conclusion encoded in free text.
CREATE FUNCTION public.atlas_groq_set_compliance(
  _active boolean,
  _provider_terms_evidence_ref text DEFAULT NULL,
  _retention_evidence_ref text DEFAULT NULL,
  _verified_adult_policy_evidence_ref text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor_id uuid := auth.uid();
  checked_at timestamptz := pg_catalog.clock_timestamp();
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.atlas_founder_operators AS operator WHERE operator.user_id = actor_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _active IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'GROQ_COMPLIANCE_STATE_REQUIRED';
  END IF;

  IF _active AND (
    _provider_terms_evidence_ref IS NULL OR pg_catalog.length(pg_catalog.btrim(_provider_terms_evidence_ref)) NOT BETWEEN 8 AND 500
    OR _retention_evidence_ref IS NULL OR pg_catalog.length(pg_catalog.btrim(_retention_evidence_ref)) NOT BETWEEN 8 AND 500
    OR _verified_adult_policy_evidence_ref IS NULL OR pg_catalog.length(pg_catalog.btrim(_verified_adult_policy_evidence_ref)) NOT BETWEEN 8 AND 500
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'GROQ_COMPLIANCE_EVIDENCE_REQUIRED';
  END IF;

  PERFORM 1 FROM public.atlas_groq_limit_config WHERE id = 1 FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GROQ_LIMIT_CONFIGURATION_UNAVAILABLE';
  END IF;

  IF _active THEN
    UPDATE public.atlas_groq_limit_config
    SET compliance_enabled = true,
      provider_terms_reviewed_at = checked_at,
      provider_terms_evidence_ref = pg_catalog.btrim(_provider_terms_evidence_ref),
      retention_reviewed_at = checked_at,
      retention_evidence_ref = pg_catalog.btrim(_retention_evidence_ref),
      verified_adult_policy_reviewed_at = checked_at,
      verified_adult_policy_evidence_ref = pg_catalog.btrim(_verified_adult_policy_evidence_ref)
    WHERE id = 1;
    INSERT INTO public.atlas_groq_compliance_events(
      actor_user_id, action, provider_terms_evidence_ref, retention_evidence_ref, verified_adult_policy_evidence_ref, created_at
    ) VALUES (
      actor_id, 'activated', pg_catalog.btrim(_provider_terms_evidence_ref), pg_catalog.btrim(_retention_evidence_ref),
      pg_catalog.btrim(_verified_adult_policy_evidence_ref), checked_at
    );
  ELSE
    UPDATE public.atlas_groq_limit_config SET compliance_enabled = false WHERE id = 1;
    INSERT INTO public.atlas_groq_compliance_events(actor_user_id, action, created_at)
      VALUES (actor_id, 'deactivated', checked_at);
  END IF;
  RETURN _active;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_groq_set_compliance(boolean,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_groq_set_compliance(boolean,text,text,text) TO authenticated;

-- This is deliberately independent of both entitlements and the in-progress
-- self-declaration UX.  It is the only predicate used to authorize sending
-- learner content to Groq: a current operator review must affirm adulthood.
-- The row lock remains held through the caller's transaction so a concurrent
-- review withdrawal cannot race an upstream dispatch.
CREATE FUNCTION eligibility_private.groq_verified_adult_for(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF _user_id IS NULL THEN
    RETURN false;
  END IF;
  PERFORM 1
  FROM eligibility_private.account_reviews AS review
  WHERE review.user_id = _user_id
    AND review.decision = 'approved'
    AND review.age_band = 'adult_18_plus'
    AND review.reviewed_at <= pg_catalog.clock_timestamp()
    AND review.valid_until > pg_catalog.clock_timestamp()
  FOR SHARE;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.groq_verified_adult_for(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE INDEX IF NOT EXISTS atlas_usage_requests_user_created_at_idx
  ON public.atlas_usage_requests(user_id, created_at DESC);

-- Replaces only the Groq gate.  The existing generic reservation is still the
-- source of truth for entitlement, closed-pilot, allowance, credit, emergency
-- shutdown, individual/global spend, snapshotting, and reconciliation.
CREATE OR REPLACE FUNCTION public.atlas_reserve_groq_request(
  _user_id uuid,
  _request_id text,
  _credits integer,
  _max_output integer,
  _input_token_bound integer,
  _required_tier public.subscription_tier
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  cfg public.atlas_groq_limit_config%ROWTYPE;
  rate public.atlas_verified_metering_rates%ROWTYPE;
  existing public.atlas_usage_requests%ROWTYPE;
  result jsonb;
  minute_requests bigint;
  day_requests bigint;
  minute_tokens bigint;
  day_tokens bigint;
  account_minute_requests bigint;
  account_day_requests bigint;
  account_minute_tokens bigint;
  account_day_tokens bigint;
  requested_tokens bigint;
  captured_at timestamptz;
BEGIN
  IF _user_id IS NULL OR NULLIF(_request_id, '') IS NULL
    OR pg_catalog.length(_request_id) > 120
    OR _credits IS NULL OR _credits <= 0
    OR _input_token_bound IS NULL OR _input_token_bound NOT BETWEEN 1 AND 131072
    OR _max_output IS NULL OR _max_output NOT BETWEEN 1 AND 16000
    OR _required_tier IS NULL THEN
    RAISE EXCEPTION 'INVALID_GROQ_RESERVATION';
  END IF;
  requested_tokens := _input_token_bound::bigint + _max_output::bigint;

  -- The single row is an intentionally coarse lock: it serializes global and
  -- per-account quota observations, cooldown changes and compliance state.
  SELECT * INTO cfg FROM public.atlas_groq_limit_config WHERE id = 1 FOR UPDATE;
  captured_at := pg_catalog.clock_timestamp();
  IF NOT FOUND OR NOT cfg.enabled OR NOT cfg.compliance_enabled
    OR cfg.provider_terms_reviewed_at IS NULL OR cfg.retention_reviewed_at IS NULL
    OR cfg.verified_adult_policy_reviewed_at IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.provider_terms_evidence_ref), '') IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.retention_evidence_ref), '') IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.verified_adult_policy_evidence_ref), '') IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'groq_disabled');
  END IF;

  -- Entitlements can grant product access but can never authorize provider
  -- transmission.  Do this before the generic authorized reservation.
  IF NOT eligibility_private.groq_verified_adult_for(_user_id) THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'provider_eligibility_required');
  END IF;

  SELECT * INTO existing
  FROM public.atlas_usage_requests
  WHERE user_id = _user_id AND request_id = _request_id
  FOR UPDATE;
  IF FOUND THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'duplicate', true, 'request_uuid', existing.id);
  END IF;
  IF cfg.cooldown_until > captured_at THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'provider_cooldown',
      'retry_after', pg_catalog.ceil(EXTRACT(epoch FROM cfg.cooldown_until - captured_at))::integer);
  END IF;

  -- Lock the verified rate row before checking the bound and delegating to the
  -- generic reservation.  This makes the limit check and snapshot rate the
  -- same operator-verified pricing record, rather than a mutable preflight.
  SELECT * INTO rate
  FROM public.atlas_verified_metering_rates
  WHERE model = 'openai/gpt-oss-120b' AND verified_until > captured_at
  FOR SHARE;
  IF NOT FOUND OR rate.input_rate <= 0 OR rate.cached_rate <= 0 OR rate.output_rate <= 0 THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'pricing_unavailable');
  END IF;
  IF _input_token_bound > rate.input_token_ceiling THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'input_too_large');
  END IF;

  SELECT
    count(*) FILTER (WHERE reservation.created_at > captured_at - interval '1 minute'),
    count(*),
    COALESCE(sum(reservation.reserved_tokens) FILTER (WHERE reservation.created_at > captured_at - interval '1 minute'), 0),
    COALESCE(sum(reservation.reserved_tokens), 0)
  INTO minute_requests, day_requests, minute_tokens, day_tokens
  FROM public.atlas_groq_rate_reservations AS reservation
  WHERE reservation.created_at > captured_at - interval '24 hours';

  SELECT
    count(*) FILTER (WHERE reservation.created_at > captured_at - interval '1 minute'),
    count(*),
    COALESCE(sum(reservation.reserved_tokens) FILTER (WHERE reservation.created_at > captured_at - interval '1 minute'), 0),
    COALESCE(sum(reservation.reserved_tokens), 0)
  INTO account_minute_requests, account_day_requests, account_minute_tokens, account_day_tokens
  FROM public.atlas_groq_rate_reservations AS reservation
  JOIN public.atlas_usage_requests AS request ON request.id = reservation.request_uuid
  WHERE request.user_id = _user_id
    AND reservation.created_at > captured_at - interval '24 hours';

  IF minute_requests + 1 > cfg.requests_per_minute
    OR day_requests + 1 > cfg.requests_per_day
    OR minute_tokens + requested_tokens > cfg.tokens_per_minute
    OR day_tokens + requested_tokens > cfg.tokens_per_day
    OR account_minute_requests + 1 > cfg.account_requests_per_minute
    OR account_day_requests + 1 > cfg.account_requests_per_day
    OR account_minute_tokens + requested_tokens > cfg.account_tokens_per_minute
    OR account_day_tokens + requested_tokens > cfg.account_tokens_per_day THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'rate_limited');
  END IF;

  result := public.atlas_reserve_authorized_metered_request(
    _user_id, _request_id, 'openai/gpt-oss-120b', _credits, _max_output, _required_tier
  );
  IF result->>'reserved' = 'true' AND COALESCE(result->>'duplicate', 'false') = 'false' THEN
    INSERT INTO public.atlas_groq_rate_reservations(request_uuid, reserved_tokens, created_at)
      VALUES ((result->>'request_uuid')::uuid, requested_tokens::integer, captured_at);
  END IF;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reserve_groq_request(uuid,text,integer,integer,integer,public.subscription_tier)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_reserve_groq_request(uuid,text,integer,integer,integer,public.subscription_tier)
  TO service_role;

-- Completion tokens are the provider's total generated output.  Reasoning is
-- recorded as a nullable subset for audit, not added to the output charge.
-- The existing six-argument settlement function remains intact for the
-- OpenAI rollback path; Groq alone calls this versioned entry point.
ALTER TABLE public.atlas_usage_requests
  ADD COLUMN IF NOT EXISTS reasoning_tokens integer;
ALTER TABLE public.atlas_usage_requests
  ADD CONSTRAINT atlas_usage_requests_reasoning_tokens_check CHECK (
    reasoning_tokens IS NULL OR (reasoning_tokens >= 0 AND reasoning_tokens <= output_tokens)
  );

CREATE FUNCTION public.atlas_settle_groq_metered_request(
  _request_uuid uuid,
  _dispatched boolean,
  _input integer,
  _cached integer,
  _output integer,
  _reasoning integer,
  _response_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  snapshot public.atlas_metering_snapshots%ROWTYPE;
  request public.atlas_usage_requests%ROWTYPE;
  result jsonb;
  valid_usage boolean;
BEGIN
  SELECT * INTO snapshot
  FROM public.atlas_metering_snapshots
  WHERE request_uuid = _request_uuid
  FOR UPDATE;
  IF NOT FOUND OR snapshot.model <> 'openai/gpt-oss-120b' THEN
    RAISE EXCEPTION 'GROQ_METERING_SNAPSHOT_REQUIRED';
  END IF;
  SELECT * INTO request FROM public.atlas_usage_requests WHERE id = _request_uuid FOR UPDATE;
  IF NOT FOUND OR request.model <> 'openai/gpt-oss-120b' THEN
    RAISE EXCEPTION 'GROQ_METERED_REQUEST_NOT_FOUND';
  END IF;
  IF request.status <> 'reserved' THEN
    RETURN pg_catalog.jsonb_build_object('settled', true, 'duplicate', true, 'status', request.status);
  END IF;

  valid_usage := _input IS NOT NULL AND _cached IS NOT NULL AND _output IS NOT NULL
    AND _input BETWEEN 0 AND 2000000 AND _cached BETWEEN 0 AND _input
    AND _output BETWEEN 0 AND 2000000
    AND _response_id IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(_response_id)) BETWEEN 1 AND 200
    AND (_reasoning IS NULL OR _reasoning BETWEEN 0 AND _output);

  IF _dispatched IS FALSE THEN
    result := public.atlas_settle_metered_request(_request_uuid, false, NULL, NULL, NULL, NULL);
    RETURN result || pg_catalog.jsonb_build_object('reasoning_tokens', NULL);
  END IF;
  IF NOT valid_usage THEN
    result := public.atlas_settle_metered_request(_request_uuid, true, NULL, NULL, NULL, NULL);
    RETURN result || pg_catalog.jsonb_build_object('reasoning_tokens', NULL);
  END IF;

  -- The legacy settlement prices `output` once, which is exactly Groq's full
  -- completion-token quantity.  Do not add `_reasoning` to the charge.
  result := public.atlas_settle_metered_request(
    _request_uuid, true, _input, _cached, _output, pg_catalog.btrim(_response_id)
  );
  UPDATE public.atlas_usage_requests
  SET reasoning_tokens = _reasoning
  WHERE id = _request_uuid AND status = 'settled';
  RETURN result || pg_catalog.jsonb_build_object('reasoning_tokens', _reasoning);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_settle_groq_metered_request(uuid,boolean,integer,integer,integer,integer,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_settle_groq_metered_request(uuid,boolean,integer,integer,integer,integer,text)
  TO service_role;
