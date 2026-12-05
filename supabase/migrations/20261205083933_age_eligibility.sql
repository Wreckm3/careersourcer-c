-- Self-declared eligibility is not identity or age verification. For minors,
-- the 18th-birthday transition date can reveal their date of birth and is
-- retained only until the eligibility record is promoted to adult.
CREATE TABLE eligibility_private.age_declarations (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('adult', 'underage')),
  adult_eligible_on date,
  declared_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CHECK ((status = 'underage') = (adult_eligible_on IS NOT NULL))
);
CREATE TABLE eligibility_private.age_correction_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  operator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE eligibility_private.age_declarations ENABLE ROW LEVEL SECURITY;
ALTER TABLE eligibility_private.age_correction_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON eligibility_private.age_declarations, eligibility_private.age_correction_events
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION eligibility_private.parse_birth_date(_date_of_birth text)
RETURNS date LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE parsed date;
BEGIN
  IF _date_of_birth IS NULL OR _date_of_birth !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    OR pg_catalog.left(_date_of_birth, 4) = '0000' THEN RETURN NULL; END IF;
  BEGIN
    parsed := _date_of_birth::date;
  EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
    RETURN NULL;
  END;
  IF pg_catalog.to_char(parsed, 'YYYY-MM-DD') <> _date_of_birth
    OR parsed > (pg_catalog.now() AT TIME ZONE 'UTC')::date THEN RETURN NULL; END IF;
  RETURN parsed;
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.parse_birth_date(text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION eligibility_private.adult_eligibility_date(born date)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE adult_on date := (born + interval '18 years')::date;
BEGIN
  -- For a leap-day birth, March 1 is the conservative anniversary in a
  -- non-leap year. No birth date is retained by this calculation.
  IF pg_catalog.date_part('month', born) = 2 AND pg_catalog.date_part('day', born) = 29
    AND pg_catalog.date_part('day', adult_on) = 28 THEN adult_on := adult_on + 1; END IF;
  RETURN adult_on;
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.adult_eligibility_date(date) FROM PUBLIC, anon, authenticated, service_role;

-- Anonymous validation lets email-confirmation signup reject malformed dates
-- before creating the account, without placing a date in user metadata.
CREATE FUNCTION public.validate_age_declaration(_date_of_birth text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT eligibility_private.parse_birth_date(_date_of_birth) IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.validate_age_declaration(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_age_declaration(text) TO anon, authenticated;

CREATE FUNCTION eligibility_private.age_status_for(_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE answer text;
BEGIN
  UPDATE eligibility_private.age_declarations
    SET status = 'adult', adult_eligible_on = NULL
    WHERE user_id = _user_id AND status = 'underage'
      AND adult_eligible_on <= (pg_catalog.now() AT TIME ZONE 'UTC')::date;
  SELECT status INTO answer FROM eligibility_private.age_declarations WHERE user_id = _user_id;
  RETURN COALESCE(answer, 'unknown');
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.age_status_for(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_age_eligibility()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid(); current_status text; declared timestamptz;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUTH_REQUIRED'; END IF;
  current_status := eligibility_private.age_status_for(actor);
  SELECT declared_at INTO declared FROM eligibility_private.age_declarations WHERE user_id = actor;
  RETURN pg_catalog.jsonb_build_object('status', current_status, 'declared_at', declared);
END;
$$;
REVOKE ALL ON FUNCTION public.get_age_eligibility() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_age_eligibility() TO authenticated;

CREATE FUNCTION public.declare_age_eligibility(_date_of_birth text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid(); born date; adult_on date; today date;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUTH_REQUIRED'; END IF;
  born := eligibility_private.parse_birth_date(_date_of_birth);
  IF born IS NULL THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_DATE_OF_BIRTH'; END IF;
  today := (pg_catalog.now() AT TIME ZONE 'UTC')::date;
  adult_on := eligibility_private.adult_eligibility_date(born);
  INSERT INTO eligibility_private.age_declarations(user_id, status, adult_eligible_on)
    VALUES (actor, CASE WHEN adult_on <= today THEN 'adult' ELSE 'underage' END,
      CASE WHEN adult_on <= today THEN NULL ELSE adult_on END)
    ON CONFLICT (user_id) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'AGE_ALREADY_DECLARED'; END IF;
  RETURN public.get_age_eligibility();
END;
$$;
REVOKE ALL ON FUNCTION public.declare_age_eligibility(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.declare_age_eligibility(text) TO authenticated;

-- Support can reset an incorrect declaration; the account holder must then
-- declare again. The audit stores identities and time, never the birth date.
CREATE FUNCTION public.reset_age_declaration(_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR actor = _user_id OR NOT EXISTS
    (SELECT 1 FROM public.atlas_founder_operators WHERE user_id = actor) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AGE_CORRECTION_NOT_AUTHORIZED';
  END IF;
  DELETE FROM eligibility_private.age_declarations WHERE user_id = _user_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'AGE_DECLARATION_NOT_FOUND'; END IF;
  INSERT INTO eligibility_private.age_correction_events(user_id, operator_id) VALUES (_user_id, actor);
END;
$$;
REVOKE ALL ON FUNCTION public.reset_age_declaration(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_age_declaration(uuid) TO authenticated;

-- Keep the existing entitlement and financial reservation logic intact while
-- ensuring even server-side Groq reservations fail closed before spending.
ALTER FUNCTION public.atlas_reserve_authorized_metered_request(uuid,text,text,integer,integer,public.subscription_tier)
  RENAME TO atlas_reserve_authorized_metered_request_unchecked_age;
REVOKE ALL ON FUNCTION public.atlas_reserve_authorized_metered_request_unchecked_age(uuid,text,text,integer,integer,public.subscription_tier)
  FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.atlas_reserve_authorized_metered_request(
  _user_id uuid, _request_id text, _model text, _credits integer, _max_output integer,
  _required_tier public.subscription_tier
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF _model = 'openai/gpt-oss-120b' AND eligibility_private.age_status_for(_user_id) <> 'adult' THEN
    RETURN pg_catalog.jsonb_build_object('reserved', false, 'reason', 'age_eligibility_required');
  END IF;
  RETURN public.atlas_reserve_authorized_metered_request_unchecked_age(
    _user_id, _request_id, _model, _credits, _max_output, _required_tier);
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reserve_authorized_metered_request(uuid,text,text,integer,integer,public.subscription_tier)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_reserve_authorized_metered_request(uuid,text,text,integer,integer,public.subscription_tier)
  TO service_role;
