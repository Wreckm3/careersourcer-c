-- Simplified, proportionate age assurance.
--
-- A date declaration remains an immutable routing signal, not identity or age
-- verification. It can complete ordinary adult onboarding, but it cannot
-- authorize transmission to an adult-only provider. No DOB, identity document,
-- or verification payload is stored here: only an age band, an eventual
-- eligibility date for non-adults, and opaque evidence references already used
-- by the restricted review ledger.

-- Distinguish the 13+ product minimum from the additional safeguards for
-- teenagers. Existing underage declarations are classified from the already
-- stored adult-eligibility date; no new DOB value is introduced.
ALTER TABLE eligibility_private.age_declarations
  DROP CONSTRAINT IF EXISTS age_declarations_status_check,
  DROP CONSTRAINT IF EXISTS age_declarations_check;

WITH current_day AS (
  SELECT (pg_catalog.now() AT TIME ZONE 'UTC')::date AS value
)
UPDATE eligibility_private.age_declarations AS declaration
SET
  status = CASE
    WHEN declaration.adult_eligible_on <= current_day.value THEN 'adult'
    WHEN declaration.adult_eligible_on <= (current_day.value + interval '5 years')::date THEN 'teen_13_17'
    ELSE 'under_13'
  END,
  adult_eligible_on = CASE
    WHEN declaration.adult_eligible_on <= current_day.value THEN NULL
    ELSE declaration.adult_eligible_on
  END
FROM current_day
WHERE declaration.status = 'underage';

ALTER TABLE eligibility_private.age_declarations
  ADD CONSTRAINT age_declarations_status_check
    CHECK (status IN ('adult', 'teen_13_17', 'under_13')),
  ADD CONSTRAINT age_declarations_eligibility_date_check
    CHECK (
      (status = 'adult' AND adult_eligible_on IS NULL)
      OR (status IN ('teen_13_17', 'under_13') AND adult_eligible_on IS NOT NULL)
    );

CREATE OR REPLACE FUNCTION eligibility_private.age_declaration_status_for_birth(_born date)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  today date := (pg_catalog.now() AT TIME ZONE 'UTC')::date;
  adult_on date;
BEGIN
  IF _born IS NULL THEN
    RETURN 'unknown';
  END IF;
  adult_on := eligibility_private.adult_eligibility_date(_born);
  IF adult_on <= today THEN
    RETURN 'adult';
  END IF;
  -- The retained 18th-birthday date is sufficient to identify the 13th
  -- birthday without retaining the original DOB. The same conservative leap
  -- day convention as adult_eligibility_date applies.
  IF adult_on <= (today + interval '5 years')::date THEN
    RETURN 'teen_13_17';
  END IF;
  RETURN 'under_13';
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.age_declaration_status_for_birth(date)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION eligibility_private.age_status_for(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  today date := (pg_catalog.now() AT TIME ZONE 'UTC')::date;
  answer text;
BEGIN
  -- Promote without retaining or reconstructing the original DOB.
  UPDATE eligibility_private.age_declarations
    SET status = 'adult', adult_eligible_on = NULL
    WHERE user_id = _user_id
      AND status IN ('under_13', 'teen_13_17')
      AND adult_eligible_on <= today;

  UPDATE eligibility_private.age_declarations
    SET status = 'teen_13_17'
    WHERE user_id = _user_id
      AND status = 'under_13'
      AND adult_eligible_on <= (today + interval '5 years')::date;

  SELECT status INTO answer
  FROM eligibility_private.age_declarations
  WHERE user_id = _user_id;
  RETURN COALESCE(answer, 'unknown');
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.age_status_for(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- This anonymous preflight intentionally returns only a category for a date
-- supplied in the current request. It stores nothing and lets email signup
-- explain the 13+ minimum before creating an account. Google must still make
-- the declaration after OAuth because Auth does not provide a safe place to
-- send a DOB into its pre-creation hook.
CREATE FUNCTION public.preflight_age_declaration(_date_of_birth text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  born date;
  declaration_status text;
BEGIN
  born := eligibility_private.parse_birth_date(_date_of_birth);
  IF born IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('status', 'invalid');
  END IF;
  declaration_status := eligibility_private.age_declaration_status_for_birth(born);
  RETURN pg_catalog.jsonb_build_object(
    'status', CASE WHEN declaration_status = 'under_13' THEN 'under_13' ELSE 'eligible' END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.preflight_age_declaration(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preflight_age_declaration(text) TO anon, authenticated;

-- Preserve the existing boolean endpoint for callers that only need a
-- pre-signup yes/no decision. Under-13 input is not a valid signup date.
CREATE OR REPLACE FUNCTION public.validate_age_declaration(_date_of_birth text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (public.preflight_age_declaration(_date_of_birth)->>'status') = 'eligible';
$$;
REVOKE ALL ON FUNCTION public.validate_age_declaration(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_age_declaration(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.declare_age_eligibility(_date_of_birth text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  born date;
  adult_on date;
  declaration_status text;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUTH_REQUIRED';
  END IF;
  born := eligibility_private.parse_birth_date(_date_of_birth);
  IF born IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_DATE_OF_BIRTH';
  END IF;
  adult_on := eligibility_private.adult_eligibility_date(born);
  declaration_status := eligibility_private.age_declaration_status_for_birth(born);

  -- Store the one-way under-13 outcome as well. This blocks an account that
  -- reached this authenticated path from simply retrying with a different DOB,
  -- while retaining only the same eventual-adult date used for other minors.
  INSERT INTO eligibility_private.age_declarations(user_id, status, adult_eligible_on)
    VALUES (
      actor,
      declaration_status,
      CASE WHEN declaration_status = 'adult' THEN NULL ELSE adult_on END
    )
    ON CONFLICT (user_id) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'AGE_ALREADY_DECLARED';
  END IF;
  RETURN public.get_age_eligibility();
END;
$$;
REVOKE ALL ON FUNCTION public.declare_age_eligibility(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.declare_age_eligibility(text) TO authenticated;

-- A reviewed external assurance can eventually replace routine operator
-- review, but there is deliberately no active method or assertion seeded by
-- this migration. An assertion remains independent only when both its opaque
-- evidence reference and a separately reviewed method are present.
CREATE TABLE eligibility_private.adult_assurance_methods (
  method text PRIMARY KEY CHECK (method ~ '^[a-z0-9_-]{3,64}$'),
  state text NOT NULL CHECK (state IN ('reviewed_active', 'suspended')),
  reviewed_at timestamptz NOT NULL,
  evidence_ref text NOT NULL CHECK (evidence_ref ~ '^[A-Za-z0-9_-]{8,80}$')
);
ALTER TABLE eligibility_private.adult_assurance_methods ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON eligibility_private.adult_assurance_methods
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON eligibility_private.adult_assurance_methods TO service_role;

ALTER TABLE eligibility_private.account_reviews
  ADD COLUMN assurance_source text NOT NULL DEFAULT 'legacy_operator_review',
  ADD COLUMN assurance_method text;
ALTER TABLE eligibility_private.account_reviews
  ADD CONSTRAINT account_reviews_assurance_source_check
    CHECK (assurance_source IN ('legacy_operator_review', 'independent_age_assurance', 'guardian_consent_verification')),
  ADD CONSTRAINT account_reviews_assurance_method_check
    CHECK ((assurance_source = 'independent_age_assurance') = (assurance_method IS NOT NULL)),
  ADD CONSTRAINT account_reviews_assurance_method_fkey
    FOREIGN KEY (assurance_method)
    REFERENCES eligibility_private.adult_assurance_methods(method)
    ON DELETE RESTRICT;

ALTER TABLE eligibility_private.account_reviews
  DROP CONSTRAINT IF EXISTS account_reviews_decision_check;
ALTER TABLE eligibility_private.account_reviews
  ADD CONSTRAINT account_reviews_decision_check
    CHECK (decision IN ('approved', 'withdrawn', 'denied', 'additional_verification_required'));

-- The status is deliberately less permissive than the historical reviewed
-- predicate: adult self-declaration unlocks normal product onboarding, while
-- teens require a current verified guardian-consent review and any conflict or
-- uncertainty remains in an additional-verification path.
CREATE FUNCTION eligibility_private.account_onboarding_status_for(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  declaration_status text;
  review eligibility_private.account_reviews%ROWTYPE;
  current_time timestamptz := pg_catalog.clock_timestamp();
BEGIN
  declaration_status := eligibility_private.age_status_for(_user_id);
  IF declaration_status = 'unknown' THEN
    RETURN 'age_declaration_required';
  END IF;
  IF declaration_status = 'under_13' THEN
    RETURN 'minimum_age_not_met';
  END IF;

  SELECT * INTO review
  FROM eligibility_private.account_reviews
  WHERE user_id = _user_id;

  -- A recorded denial, withdrawal, or uncertainty cannot be made harmless by
  -- waiting for its former validity date to pass. It stays unresolved until an
  -- authorised process replaces the record. Age-band conflicts matter while a
  -- review is current; an old teen record must not stop a later adult path.
  IF FOUND AND review.decision IN ('withdrawn', 'denied', 'additional_verification_required') THEN
    RETURN 'additional_verification_required';
  END IF;
  IF FOUND
    AND review.reviewed_at <= current_time
    AND review.valid_until > current_time
    AND (
      (declaration_status = 'adult' AND review.age_band <> 'adult_18_plus')
      OR (declaration_status = 'teen_13_17' AND review.age_band <> 'teen_13_17')
    ) THEN
    RETURN 'additional_verification_required';
  END IF;

  IF declaration_status = 'adult' THEN
    RETURN 'adult_eligible';
  END IF;

  IF FOUND
    AND review.decision = 'approved'
    AND review.age_band = 'teen_13_17'
    AND review.reviewed_at <= current_time
    AND review.valid_until > current_time
    AND review.guardian_consent_at IS NOT NULL THEN
    RETURN 'teen_eligible';
  END IF;
  RETURN 'teen_guardian_consent_required';
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.account_onboarding_status_for(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION eligibility_private.current_account_onboarding_eligible()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND eligibility_private.account_onboarding_status_for(auth.uid())
      IN ('adult_eligible', 'teen_eligible');
$$;
REVOKE ALL ON FUNCTION eligibility_private.current_account_onboarding_eligible()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION eligibility_private.current_account_onboarding_eligible() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_age_eligibility()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  current_status text;
  onboarding_status text;
  declared timestamptz;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUTH_REQUIRED';
  END IF;
  onboarding_status := eligibility_private.account_onboarding_status_for(actor);
  current_status := eligibility_private.age_status_for(actor);
  SELECT declared_at INTO declared
  FROM eligibility_private.age_declarations
  WHERE user_id = actor;
  RETURN pg_catalog.jsonb_build_object(
    'status', current_status,
    'onboarding_status', onboarding_status,
    'declared_at', declared
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_age_eligibility() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_age_eligibility() TO authenticated;

-- Terms acknowledgement is part of ordinary account onboarding, not a claim
-- that an adult is independently verified. The provider-specific predicate
-- remains stricter below.
DROP POLICY IF EXISTS terms_acceptances_insert_own ON public.account_terms_acceptances;
CREATE POLICY terms_acceptances_insert_own
  ON public.account_terms_acceptances
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (SELECT eligibility_private.current_account_onboarding_eligible())
    AND EXISTS (
      SELECT 1
      FROM public.terms_versions AS version
      WHERE version.version = account_terms_acceptances.version
        AND version.retired_at IS NULL
        AND version.published_at <= (SELECT now())
    )
  );

-- A legacy operator review remains valid until a reviewed independent method
-- is actually established. A declaration, OAuth identity, terms acceptance,
-- Founder entitlement, or an unreviewed method never becomes provider proof.
CREATE OR REPLACE FUNCTION eligibility_private.groq_verified_adult_for(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  review eligibility_private.account_reviews%ROWTYPE;
  method eligibility_private.adult_assurance_methods%ROWTYPE;
  current_time timestamptz := pg_catalog.clock_timestamp();
BEGIN
  IF _user_id IS NULL THEN
    RETURN false;
  END IF;
  SELECT * INTO review
  FROM eligibility_private.account_reviews
  WHERE user_id = _user_id
    AND decision = 'approved'
    AND age_band = 'adult_18_plus'
    AND reviewed_at <= current_time
    AND valid_until > current_time
  FOR SHARE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF review.assurance_source = 'legacy_operator_review' THEN
    RETURN true;
  END IF;
  IF review.assurance_source <> 'independent_age_assurance' THEN
    RETURN false;
  END IF;
  SELECT * INTO method
  FROM eligibility_private.adult_assurance_methods AS assurance_method
  WHERE assurance_method.method = review.assurance_method
  FOR SHARE;
  RETURN FOUND
    AND method.state = 'reviewed_active'
    AND method.reviewed_at <= current_time;
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.groq_verified_adult_for(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION eligibility_private.groq_eligibility_status_for(_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  declaration_status text;
  review eligibility_private.account_reviews%ROWTYPE;
  current_time timestamptz := pg_catalog.clock_timestamp();
BEGIN
  declaration_status := eligibility_private.age_status_for(_user_id);
  IF declaration_status = 'unknown' THEN
    RETURN 'age_declaration_required';
  END IF;
  IF declaration_status = 'under_13' THEN
    RETURN 'minimum_age_not_met';
  END IF;
  IF declaration_status = 'teen_13_17' THEN
    RETURN 'minor_provider_ineligible';
  END IF;

  SELECT * INTO review
  FROM eligibility_private.account_reviews
  WHERE user_id = _user_id;
  IF FOUND AND review.decision IN ('withdrawn', 'denied', 'additional_verification_required') THEN
    RETURN 'additional_verification_required';
  END IF;
  IF FOUND
    AND review.reviewed_at <= current_time
    AND review.valid_until > current_time
    AND (
      review.age_band <> 'adult_18_plus'
      OR (review.assurance_source = 'independent_age_assurance'
        AND NOT eligibility_private.groq_verified_adult_for(_user_id))
    ) THEN
    RETURN 'additional_verification_required';
  END IF;
  IF eligibility_private.groq_verified_adult_for(_user_id) THEN
    RETURN 'eligible';
  END IF;
  RETURN 'independent_assurance_required';
END;
$$;
REVOKE ALL ON FUNCTION eligibility_private.groq_eligibility_status_for(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_groq_eligibility()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUTH_REQUIRED';
  END IF;
  RETURN pg_catalog.jsonb_build_object(
    'status', eligibility_private.groq_eligibility_status_for(actor)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_groq_eligibility() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_groq_eligibility() TO authenticated;
