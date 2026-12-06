-- Recheck the provider hold and global emergency switch immediately before
-- dispatch. The reservation may predate a shutdown or another request's 429.
-- This prevents dispatch when either control was already active at this check;
-- no database transaction can cover the subsequent external HTTP call.
CREATE OR REPLACE FUNCTION public.atlas_groq_dispatch_authorized(_request_uuid uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  request public.atlas_usage_requests%ROWTYPE;
  cfg public.atlas_groq_limit_config%ROWTYPE;
  controls public.atlas_financial_controls%ROWTYPE;
  cfg_found boolean;
BEGIN
  IF _request_uuid IS NULL THEN
    RETURN false;
  END IF;
  -- Match reservation's config -> request lock order.
  SELECT * INTO cfg FROM public.atlas_groq_limit_config WHERE id = 1 FOR SHARE;
  cfg_found := FOUND;
  SELECT * INTO request FROM public.atlas_usage_requests
  WHERE id = _request_uuid AND model = 'openai/gpt-oss-120b' AND status = 'reserved'
  FOR SHARE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF NOT cfg_found OR NOT cfg.enabled OR NOT cfg.compliance_enabled
    OR cfg.provider_terms_reviewed_at IS NULL OR cfg.retention_reviewed_at IS NULL
    OR cfg.verified_adult_policy_reviewed_at IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.provider_terms_evidence_ref), '') IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.retention_evidence_ref), '') IS NULL
    OR NULLIF(pg_catalog.btrim(cfg.verified_adult_policy_evidence_ref), '') IS NULL
    OR cfg.cooldown_until > pg_catalog.clock_timestamp() THEN
    DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid = _request_uuid;
    RETURN false;
  END IF;

  SELECT * INTO controls FROM public.atlas_financial_controls WHERE id = 1 FOR SHARE;
  IF NOT FOUND OR controls.emergency_shutdown THEN
    DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid = _request_uuid;
    RETURN false;
  END IF;
  IF eligibility_private.age_status_for(request.user_id) <> 'adult'
    OR NOT eligibility_private.groq_verified_adult_for(request.user_id) THEN
    DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid = _request_uuid;
    RETURN false;
  END IF;
  -- A previously blocked request has had its quota reservation removed and
  -- must not become dispatchable again when the control is lifted.
  RETURN EXISTS (SELECT 1 FROM public.atlas_groq_rate_reservations WHERE request_uuid = _request_uuid);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_groq_dispatch_authorized(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_groq_dispatch_authorized(uuid) TO service_role;

-- An observed provider response ID is evidence binding. Take the same wallet
-- then snapshot locks as the underlying reconciler before comparing it, so a
-- concurrent response-ID observation cannot be overwritten by reconciliation.
CREATE OR REPLACE FUNCTION public.atlas_reconcile_groq_metered_request(
  _request_uuid uuid, _outcome text, _refund_credits boolean, _evidence_reference text,
  _input integer DEFAULT NULL, _cached integer DEFAULT NULL, _output integer DEFAULT NULL,
  _reasoning integer DEFAULT NULL, _response_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account_id uuid;
  snapshot public.atlas_metering_snapshots%ROWTYPE;
  result jsonb;
BEGIN
  SELECT user_id INTO account_id FROM public.atlas_usage_requests WHERE id = _request_uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'METERED_REQUEST_NOT_FOUND'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || account_id::text, 0));
  SELECT * INTO snapshot FROM public.atlas_metering_snapshots
  WHERE request_uuid = _request_uuid FOR UPDATE;
  IF NOT FOUND OR snapshot.model <> 'openai/gpt-oss-120b' THEN
    RAISE EXCEPTION 'GROQ_METERING_SNAPSHOT_REQUIRED';
  END IF;
  IF _reasoning IS NOT NULL AND (_output IS NULL OR _reasoning NOT BETWEEN 0 AND _output) THEN
    RAISE EXCEPTION 'INVALID_GROQ_REASONING_USAGE';
  END IF;
  IF _outcome = 'priced' AND snapshot.provider_response_id IS NOT NULL
    AND snapshot.provider_response_id IS DISTINCT FROM _response_id THEN
    RAISE EXCEPTION 'GROQ_RESPONSE_ID_MISMATCH';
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
