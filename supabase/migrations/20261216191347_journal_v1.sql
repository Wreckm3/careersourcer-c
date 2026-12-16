BEGIN;

CREATE TABLE public.learner_journals (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  entries jsonb NOT NULL DEFAULT '[]'::jsonb,
  weekly_goal integer NOT NULL DEFAULT 5 CHECK (weekly_goal BETWEEN 0 AND 7),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),

  CONSTRAINT journal_entries_limit CHECK (
    CASE WHEN jsonb_typeof(entries) = 'array'
      THEN jsonb_array_length(entries) <= 200
      ELSE false
    END
  ),

  CONSTRAINT journal_storage_limit CHECK (
    octet_length(entries::text) <= 2097152
  )
);

ALTER TABLE public.learner_journals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.learner_journals
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.learner_journals TO authenticated;

CREATE POLICY journal_read_own
ON public.learner_journals
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND (SELECT public.get_age_eligibility()->>'onboarding_status')
    IN ('adult_eligible', 'teen_eligible')
);

CREATE POLICY journal_insert_own
ON public.learner_journals
FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND (SELECT public.get_age_eligibility()->>'onboarding_status')
    IN ('adult_eligible', 'teen_eligible')
);

CREATE POLICY journal_update_own
ON public.learner_journals
FOR UPDATE TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND (SELECT public.get_age_eligibility()->>'onboarding_status')
    IN ('adult_eligible', 'teen_eligible')
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND (SELECT public.get_age_eligibility()->>'onboarding_status')
    IN ('adult_eligible', 'teen_eligible')
);

CREATE POLICY journal_delete_own
ON public.learner_journals
FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()));

COMMIT;
