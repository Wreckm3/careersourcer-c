-- Operator must verify their account limits and explicitly enable this gate.
CREATE TABLE public.atlas_groq_limit_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  requests_per_minute integer NOT NULL DEFAULT 30 CHECK (requests_per_minute BETWEEN 1 AND 30),
  requests_per_day integer NOT NULL DEFAULT 1000 CHECK (requests_per_day BETWEEN 1 AND 1000),
  tokens_per_minute integer NOT NULL DEFAULT 8000 CHECK (tokens_per_minute BETWEEN 1 AND 8000),
  tokens_per_day integer NOT NULL DEFAULT 200000 CHECK (tokens_per_day BETWEEN 1 AND 200000),
  cooldown_until timestamptz
);
INSERT INTO public.atlas_groq_limit_config(id) VALUES (1);

CREATE TABLE public.atlas_groq_rate_reservations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_uuid uuid UNIQUE REFERENCES public.atlas_usage_requests(id) ON DELETE SET NULL,
  reserved_tokens integer NOT NULL CHECK (reserved_tokens > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX atlas_groq_rate_reservations_created_at_idx ON public.atlas_groq_rate_reservations(created_at);
ALTER TABLE public.atlas_groq_limit_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_groq_rate_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_groq_limit_config, public.atlas_groq_rate_reservations FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.atlas_reserve_groq_request(
  _user_id uuid, _request_id text, _credits integer, _max_output integer,
  _input_token_bound integer, _required_tier public.subscription_tier
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cfg public.atlas_groq_limit_config%ROWTYPE;
  existing public.atlas_usage_requests%ROWTYPE;
  result jsonb;
  minute_requests bigint;
  day_requests bigint;
  minute_tokens bigint;
  day_tokens bigint;
  requested_tokens bigint;
  captured_at timestamptz;
BEGIN
  IF _user_id IS NULL OR NULLIF(_request_id, '') IS NULL OR _input_token_bound IS NULL
    OR _input_token_bound < 1 OR _input_token_bound > 2000000
    OR _max_output IS NULL OR _max_output NOT BETWEEN 1 AND 16000 OR _required_tier IS NULL THEN
    RAISE EXCEPTION 'INVALID_GROQ_RESERVATION';
  END IF;
  requested_tokens := _input_token_bound::bigint + _max_output;
  -- This single row serializes quota and cooldown changes across all users.
  SELECT * INTO cfg FROM public.atlas_groq_limit_config WHERE id = 1 FOR UPDATE;
  captured_at := pg_catalog.clock_timestamp();
  IF NOT FOUND OR NOT cfg.enabled THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'groq_disabled');
  END IF;
  SELECT * INTO existing FROM public.atlas_usage_requests WHERE user_id = _user_id AND request_id = _request_id;
  IF FOUND THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'duplicate', true, 'request_uuid', existing.id);
  END IF;
  IF cfg.cooldown_until > captured_at THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'provider_cooldown',
      'retry_after', pg_catalog.ceil(EXTRACT(epoch FROM cfg.cooldown_until - captured_at))::integer);
  END IF;
  SELECT count(*) FILTER (WHERE created_at > captured_at - interval '1 minute'), count(*),
    COALESCE(sum(reserved_tokens) FILTER (WHERE created_at > captured_at - interval '1 minute'), 0),
    COALESCE(sum(reserved_tokens), 0)
  INTO minute_requests, day_requests, minute_tokens, day_tokens
  FROM public.atlas_groq_rate_reservations WHERE created_at > captured_at - interval '24 hours';
  IF minute_requests + 1 > cfg.requests_per_minute OR day_requests + 1 > cfg.requests_per_day
    OR minute_tokens + requested_tokens > cfg.tokens_per_minute OR day_tokens + requested_tokens > cfg.tokens_per_day THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'rate_limited');
  END IF;
  result := public.atlas_reserve_authorized_metered_request(_user_id, _request_id,
    'openai/gpt-oss-120b', _credits, _max_output, _required_tier);
  IF result->>'reserved' = 'true' AND COALESCE(result->>'duplicate', 'false') = 'false' THEN
    INSERT INTO public.atlas_groq_rate_reservations(request_uuid, reserved_tokens, created_at)
    VALUES ((result->>'request_uuid')::uuid, requested_tokens::integer, captured_at);
  END IF;
  RETURN result;
END;
$$;

CREATE FUNCTION public.atlas_groq_cooldown(_seconds integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF _seconds IS NULL OR _seconds NOT BETWEEN 1 AND 86400 THEN
    RAISE EXCEPTION 'INVALID_GROQ_COOLDOWN';
  END IF;
  UPDATE public.atlas_groq_limit_config
  SET cooldown_until = GREATEST(COALESCE(cooldown_until, '-infinity'::timestamptz),
    pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => _seconds)) WHERE id = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reserve_groq_request(uuid,text,integer,integer,integer,public.subscription_tier) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.atlas_groq_cooldown(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_reserve_groq_request(uuid,text,integer,integer,integer,public.subscription_tier) TO service_role;
GRANT EXECUTE ON FUNCTION public.atlas_groq_cooldown(integer) TO service_role;
