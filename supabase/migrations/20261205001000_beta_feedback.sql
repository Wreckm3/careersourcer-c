-- Feedback is private to authorized operators; callers use narrow RPCs only.
CREATE TABLE public.atlas_beta_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('bug', 'poor_ai_response', 'confusing_explanation', 'learning_difficulty', 'feature_suggestion', 'general')),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 2000),
  rating integer CHECK (rating BETWEEN 1 AND 5),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'investigating', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX atlas_beta_feedback_rate_idx ON public.atlas_beta_feedback (user_id, created_at DESC);
CREATE INDEX atlas_beta_feedback_category_idx ON public.atlas_beta_feedback (category, created_at DESC);
ALTER TABLE public.atlas_beta_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.atlas_beta_feedback FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.submit_beta_feedback(_category text, _description text, _rating integer DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  clean_description text;
  submitted_id uuid;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'BETA_FEEDBACK_ACCESS_REQUIRED';
  END IF;
  -- Share the entitlement lock used by beta revocation, and serialize rate checks.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('atlas-wallet:' || actor::text, 0));
  IF NOT public.has_beta_atlas_entitlement() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'BETA_FEEDBACK_ACCESS_REQUIRED';
  END IF;
  clean_description := pg_catalog.regexp_replace(_description, '^\s+|\s+$', '', 'g');
  IF _category IS NULL OR _category NOT IN ('bug', 'poor_ai_response', 'confusing_explanation', 'learning_difficulty', 'feature_suggestion', 'general')
     OR clean_description IS NULL OR pg_catalog.char_length(clean_description) NOT BETWEEN 1 AND 2000
     OR (_rating IS NOT NULL AND _rating NOT BETWEEN 1 AND 5) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_FEEDBACK_INVALID_INPUT';
  END IF;
  IF (SELECT count(*) FROM public.atlas_beta_feedback WHERE user_id = actor AND created_at > pg_catalog.clock_timestamp() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'BETA_FEEDBACK_RATE_LIMIT';
  END IF;
  INSERT INTO public.atlas_beta_feedback (user_id, category, description, rating)
  VALUES (actor, _category, clean_description, _rating) RETURNING id INTO submitted_id;
  RETURN submitted_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_beta_feedback(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_beta_feedback(text, text, integer) TO authenticated;

CREATE FUNCTION public.list_beta_feedback(_category text DEFAULT NULL, _offset integer DEFAULT 0)
RETURNS TABLE(id uuid, category text, description text, rating integer, status text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.atlas_founder_operators WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _offset IS NULL OR _offset < 0 OR (_category IS NOT NULL AND _category NOT IN ('bug', 'poor_ai_response', 'confusing_explanation', 'learning_difficulty', 'feature_suggestion', 'general')) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_FEEDBACK_INVALID_INPUT';
  END IF;
  RETURN QUERY SELECT feedback.id, feedback.category, feedback.description, feedback.rating, feedback.status, feedback.created_at
    FROM public.atlas_beta_feedback AS feedback
    WHERE _category IS NULL OR feedback.category = _category
    ORDER BY feedback.created_at DESC, feedback.id DESC LIMIT 50 OFFSET _offset;
END;
$$;
REVOKE ALL ON FUNCTION public.list_beta_feedback(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_beta_feedback(text, integer) TO authenticated;

CREATE FUNCTION public.set_beta_feedback_status(_id uuid, _status text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.atlas_founder_operators WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_OPERATOR_REQUIRED';
  END IF;
  IF _id IS NULL OR _status IS NULL OR _status NOT IN ('new', 'investigating', 'resolved') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'BETA_FEEDBACK_INVALID_INPUT';
  END IF;
  UPDATE public.atlas_beta_feedback SET status = _status WHERE id = _id;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.set_beta_feedback_status(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_beta_feedback_status(uuid, text) TO authenticated;
