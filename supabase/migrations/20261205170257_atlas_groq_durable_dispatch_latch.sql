-- A single durable in-flight dispatch acts as a fail-closed provider circuit.
-- It deliberately has no automatic expiry: neither a process crash nor an
-- unknown provider outcome proves that a cooldown is unnecessary.
CREATE TABLE public.atlas_groq_dispatch_latch (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  request_uuid uuid REFERENCES public.atlas_usage_requests(id) ON DELETE RESTRICT,
  lease uuid,
  acquired_at timestamptz,
  CHECK ((request_uuid IS NULL AND lease IS NULL AND acquired_at IS NULL)
      OR (request_uuid IS NOT NULL AND lease IS NOT NULL AND acquired_at IS NOT NULL))
);
INSERT INTO public.atlas_groq_dispatch_latch(id) VALUES (1);
ALTER TABLE public.atlas_groq_dispatch_latch ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_groq_dispatch_latch FROM PUBLIC, anon, authenticated, service_role;

-- A released latch never makes an earlier reservation dispatchable a second
-- time, even if its financial settlement is still pending.
CREATE TABLE public.atlas_groq_dispatch_attempts (
  request_uuid uuid PRIMARY KEY REFERENCES public.atlas_usage_requests(id) ON DELETE RESTRICT,
  acquired_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE public.atlas_groq_dispatch_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_groq_dispatch_attempts FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.atlas_groq_dispatch_recoveries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  request_uuid uuid NOT NULL REFERENCES public.atlas_usage_requests(id) ON DELETE RESTRICT,
  recovered_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  evidence_ref text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(evidence_ref)) BETWEEN 8 AND 200)
);
ALTER TABLE public.atlas_groq_dispatch_recoveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_groq_dispatch_recoveries FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.atlas_groq_begin_dispatch(_request_uuid uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  current_latch public.atlas_groq_dispatch_latch%ROWTYPE;
  new_lease uuid;
BEGIN
  IF _request_uuid IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO current_latch FROM public.atlas_groq_dispatch_latch WHERE id = 1 FOR UPDATE;
  IF NOT FOUND OR current_latch.request_uuid IS NOT NULL THEN RETURN NULL; END IF;
  -- Reject a reservation created by an old handler that did not first claim
  -- an immutable, server-owned operation for this user and request ID.
  IF NOT EXISTS (
    SELECT 1 FROM public.atlas_usage_requests AS request
    JOIN public.atlas_operations AS operation
      ON operation.operation_id = request.request_id AND operation.user_id = request.user_id
    WHERE request.id = _request_uuid
  ) THEN RETURN NULL; END IF;
  IF public.atlas_groq_dispatch_authorized(_request_uuid) IS DISTINCT FROM true THEN RETURN NULL; END IF;
  INSERT INTO public.atlas_groq_dispatch_attempts(request_uuid) VALUES (_request_uuid)
    ON CONFLICT (request_uuid) DO NOTHING;
  IF NOT FOUND THEN RETURN NULL; END IF;
  new_lease := pg_catalog.gen_random_uuid();
  UPDATE public.atlas_groq_dispatch_latch SET request_uuid = _request_uuid,
    lease = new_lease, acquired_at = pg_catalog.clock_timestamp() WHERE id = 1;
  RETURN new_lease;
END;
$$;

-- Advisory trimming cap only. The reservation RPC still checks all current
-- quotas and existing usage atomically before admitting a request.
CREATE FUNCTION public.atlas_groq_input_cap(_max_output integer)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN _max_output IS NULL OR _max_output NOT BETWEEN 1 AND 16000 THEN NULL
    ELSE GREATEST(0, LEAST(tokens_per_minute, tokens_per_day,
      account_tokens_per_minute, account_tokens_per_day) - _max_output) END
  FROM public.atlas_groq_limit_config WHERE id = 1;
$$;

-- Finish is called only for a positively observed non-rate-limited outcome,
-- or with a bounded Retry-After for a 429. Cooldown and unlatch commit in the
-- same transaction; failed or lost writes cannot release the latch early.
CREATE FUNCTION public.atlas_groq_finish_dispatch(
  _request_uuid uuid, _lease uuid, _cooldown_seconds integer DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE held public.atlas_groq_dispatch_latch%ROWTYPE;
BEGIN
  IF _request_uuid IS NULL OR _lease IS NULL OR
    (_cooldown_seconds IS NOT NULL AND _cooldown_seconds NOT BETWEEN 1 AND 86400) THEN
    RETURN false;
  END IF;
  SELECT * INTO held FROM public.atlas_groq_dispatch_latch WHERE id = 1 FOR UPDATE;
  IF NOT FOUND OR held.request_uuid IS DISTINCT FROM _request_uuid OR held.lease IS DISTINCT FROM _lease THEN
    RETURN false;
  END IF;
  IF _cooldown_seconds IS NOT NULL THEN
    UPDATE public.atlas_groq_limit_config SET cooldown_until = GREATEST(
      COALESCE(cooldown_until, '-infinity'::timestamptz),
      pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => _cooldown_seconds)
    ) WHERE id = 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'GROQ_COOLDOWN_UNAVAILABLE'; END IF;
  END IF;
  UPDATE public.atlas_groq_dispatch_latch SET request_uuid = NULL, lease = NULL, acquired_at = NULL WHERE id = 1;
  RETURN true;
END;
$$;

-- Recovery is manual, auditable, and only with both production controls shut.
-- Operators must first stop old workers and revoke or rotate their Groq key;
-- a database fence alone cannot revoke an HTTP request or a credential.
CREATE FUNCTION public.atlas_groq_recover_dispatch(_evidence_ref text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  held public.atlas_groq_dispatch_latch%ROWTYPE;
  actor uuid := auth.uid();
  is_shutdown boolean;
  is_enabled boolean;
BEGIN
  IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.atlas_founder_operators WHERE user_id = actor)
    THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED'; END IF;
  IF _evidence_ref IS NULL OR pg_catalog.length(pg_catalog.btrim(_evidence_ref)) NOT BETWEEN 8 AND 200
    THEN RAISE EXCEPTION 'GROQ_RECOVERY_EVIDENCE_REQUIRED'; END IF;
  SELECT * INTO held FROM public.atlas_groq_dispatch_latch WHERE id = 1 FOR UPDATE;
  IF NOT FOUND OR held.request_uuid IS NULL THEN RETURN false; END IF;
  SELECT enabled INTO is_enabled FROM public.atlas_groq_limit_config WHERE id = 1 FOR SHARE;
  SELECT emergency_shutdown INTO is_shutdown FROM public.atlas_financial_controls WHERE id = 1 FOR SHARE;
  IF is_shutdown IS DISTINCT FROM true OR is_enabled IS DISTINCT FROM false
    OR held.acquired_at > pg_catalog.clock_timestamp() - interval '5 minutes' THEN
    RAISE EXCEPTION 'GROQ_RECOVERY_CONTROLS_REQUIRED';
  END IF;
  INSERT INTO public.atlas_groq_dispatch_recoveries(actor_id, request_uuid, evidence_ref)
    VALUES (actor, held.request_uuid, pg_catalog.btrim(_evidence_ref));
  UPDATE public.atlas_groq_dispatch_latch SET request_uuid = NULL, lease = NULL, acquired_at = NULL WHERE id = 1;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.atlas_groq_begin_dispatch(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.atlas_groq_input_cap(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.atlas_groq_finish_dispatch(uuid,uuid,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.atlas_groq_recover_dispatch(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.atlas_groq_begin_dispatch(uuid), public.atlas_groq_finish_dispatch(uuid,uuid,integer), public.atlas_groq_input_cap(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.atlas_groq_recover_dispatch(text) TO authenticated;
-- The old direct entry point must not let an old Edge Function bypass the latch.
REVOKE EXECUTE ON FUNCTION public.atlas_groq_dispatch_authorized(uuid) FROM service_role;
