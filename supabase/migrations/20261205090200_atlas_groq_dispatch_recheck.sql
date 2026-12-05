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
    OR _input_token_bound::bigint + _max_output::bigint > 131072
    OR _required_tier IS NULL THEN
    RAISE EXCEPTION 'INVALID_GROQ_RESERVATION';
  END IF;
  requested_tokens := _input_token_bound::bigint + _max_output::bigint;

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

CREATE FUNCTION public.atlas_groq_dispatch_authorized(_request_uuid uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  request public.atlas_usage_requests%ROWTYPE;
  cfg public.atlas_groq_limit_config%ROWTYPE;
BEGIN
  IF _request_uuid IS NULL THEN
    RETURN false;
  END IF;
  SELECT * INTO request
  FROM public.atlas_usage_requests
  WHERE id = _request_uuid AND model = 'openai/gpt-oss-120b' AND status = 'reserved'
  FOR SHARE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  SELECT * INTO cfg FROM public.atlas_groq_limit_config WHERE id = 1 FOR SHARE;
  IF NOT FOUND OR NOT cfg.enabled OR NOT cfg.compliance_enabled
    OR cfg.provider_terms_reviewed_at IS NULL OR cfg.retention_reviewed_at IS NULL
    OR cfg.verified_adult_policy_reviewed_at IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.provider_terms_evidence_ref), '') IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.retention_evidence_ref), '') IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.verified_adult_policy_evidence_ref), '') IS NULL THEN
    DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid = _request_uuid;
    RETURN false;
  END IF;
  IF eligibility_private.age_status_for(request.user_id) <> 'adult'
    OR NOT eligibility_private.groq_verified_adult_for(request.user_id) THEN
    DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid = _request_uuid;
    RETURN false;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_groq_dispatch_authorized(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_groq_dispatch_authorized(uuid) TO service_role;

CREATE FUNCTION public.atlas_record_groq_response_id(_request_uuid uuid, _response_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  snapshot public.atlas_metering_snapshots%ROWTYPE;
  request public.atlas_usage_requests%ROWTYPE;
BEGIN
  IF _request_uuid IS NULL OR _response_id IS NULL
    OR pg_catalog.length(pg_catalog.btrim(_response_id)) NOT BETWEEN 1 AND 200
    OR _response_id !~ '^[A-Za-z0-9._:-]+$' THEN
    RETURN false;
  END IF;
  SELECT * INTO snapshot FROM public.atlas_metering_snapshots
  WHERE request_uuid = _request_uuid FOR UPDATE;
  IF NOT FOUND OR snapshot.model <> 'openai/gpt-oss-120b' THEN
    RETURN false;
  END IF;
  SELECT * INTO request FROM public.atlas_usage_requests
  WHERE id = _request_uuid FOR UPDATE;
  IF NOT FOUND OR request.model <> 'openai/gpt-oss-120b' OR request.status NOT IN ('reserved','uncertain') THEN
    RETURN false;
  END IF;
  IF snapshot.provider_response_id IS NOT NULL THEN
    RETURN snapshot.provider_response_id = _response_id;
  END IF;
  UPDATE public.atlas_metering_snapshots
  SET provider_response_id = _response_id
  WHERE request_uuid = _request_uuid;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_record_groq_response_id(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_record_groq_response_id(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.atlas_settle_groq_metered_request(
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
  SELECT * INTO snapshot FROM public.atlas_metering_snapshots
  WHERE request_uuid = _request_uuid FOR UPDATE;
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
  IF _dispatched AND _response_id IS NOT NULL
    AND pg_catalog.length(pg_catalog.btrim(_response_id)) BETWEEN 1 AND 200
    AND _response_id ~ '^[A-Za-z0-9._:-]+$' THEN
    IF snapshot.provider_response_id IS NOT NULL AND snapshot.provider_response_id <> _response_id THEN
      RAISE EXCEPTION 'GROQ_RESPONSE_ID_MISMATCH';
    END IF;
    UPDATE public.atlas_metering_snapshots
    SET provider_response_id = _response_id
    WHERE request_uuid = _request_uuid;
  END IF;

  valid_usage := _input IS NOT NULL AND _cached IS NOT NULL AND _output IS NOT NULL
    AND _input BETWEEN 0 AND 2000000 AND _cached BETWEEN 0 AND _input
    AND _output BETWEEN 0 AND 2000000
    AND _response_id IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(_response_id)) BETWEEN 1 AND 200
    AND _response_id ~ '^[A-Za-z0-9._:-]+$'
    AND (_reasoning IS NULL OR _reasoning BETWEEN 0 AND _output);

  IF _dispatched IS FALSE THEN
    result := public.atlas_settle_metered_request(_request_uuid, false, NULL, NULL, NULL, NULL);
    RETURN result || pg_catalog.jsonb_build_object('reasoning_tokens', NULL);
  END IF;
  IF NOT valid_usage THEN
    result := public.atlas_settle_metered_request(_request_uuid, true, NULL, NULL, NULL, NULL);
    RETURN result || pg_catalog.jsonb_build_object('reasoning_tokens', NULL);
  END IF;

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

CREATE FUNCTION public.atlas_reconcile_groq_metered_request(
  _request_uuid uuid,
  _outcome text,
  _refund_credits boolean,
  _evidence_reference text,
  _input integer DEFAULT NULL,
  _cached integer DEFAULT NULL,
  _output integer DEFAULT NULL,
  _reasoning integer DEFAULT NULL,
  _response_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  snapshot public.atlas_metering_snapshots%ROWTYPE;
  result jsonb;
BEGIN
  SELECT * INTO snapshot FROM public.atlas_metering_snapshots
  WHERE request_uuid = _request_uuid FOR SHARE;
  IF NOT FOUND OR snapshot.model <> 'openai/gpt-oss-120b' THEN
    RAISE EXCEPTION 'GROQ_METERING_SNAPSHOT_REQUIRED';
  END IF;
  IF _reasoning IS NOT NULL AND (_output IS NULL OR _reasoning NOT BETWEEN 0 AND _output) THEN
    RAISE EXCEPTION 'INVALID_GROQ_REASONING_USAGE';
  END IF;
  result := public.atlas_reconcile_metered_request(
    _request_uuid, _outcome, _refund_credits, _evidence_reference,
    _input, _cached, _output, _response_id
  );
  IF result->>'reconciled' = 'true' AND _outcome = 'priced' THEN
    UPDATE public.atlas_usage_requests SET reasoning_tokens = _reasoning
    WHERE id = _request_uuid AND status = 'settled';
  END IF;
  RETURN result || pg_catalog.jsonb_build_object('reasoning_tokens',
    CASE WHEN _outcome = 'priced' THEN _reasoning ELSE NULL END);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reconcile_groq_metered_request(uuid,text,boolean,text,integer,integer,integer,integer,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_reconcile_groq_metered_request(uuid,text,boolean,text,integer,integer,integer,integer,text)
  TO service_role;

COMMENT ON FUNCTION eligibility_private.groq_verified_adult_for(uuid) IS
  'Checks current independently reviewed adult eligibility. Reservation and dispatch each recheck this predicate; its row lock is transaction-scoped and does not span an external provider call.';
