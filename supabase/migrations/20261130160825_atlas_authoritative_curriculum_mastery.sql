-- Authoritative curriculum mapping foundation. No production mappings are seeded.
-- Only a trusted review service may register a rubric, bind a lesson, or review evidence.
CREATE TABLE public.atlas_curriculum_modules (
  branch_id text NOT NULL CHECK (branch_id ~ '^[a-z0-9][a-z0-9-]{0,119}$'),
  track_version integer NOT NULL CHECK (track_version > 0),
  module_id text NOT NULL CHECK (module_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  rubric jsonb NOT NULL CHECK (jsonb_typeof(rubric) = 'object' AND rubric <> '{}'::jsonb AND octet_length(rubric::text) <= 12000),
  prerequisites text[] NOT NULL DEFAULT '{}' CHECK (cardinality(prerequisites) <= 20 AND array_position(prerequisites, NULL) IS NULL),
  review_ref text NOT NULL CHECK (length(btrim(review_ref)) BETWEEN 1 AND 240),
  PRIMARY KEY (branch_id, track_version, module_id)
);

CREATE TABLE public.atlas_curriculum_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id text NOT NULL,
  track_version integer NOT NULL,
  module_id text NOT NULL,
  roadmap_revision integer NOT NULL CHECK (roadmap_revision > 0),
  lesson_id text NOT NULL CHECK (lesson_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  lesson_snapshot jsonb NOT NULL CHECK (jsonb_typeof(lesson_snapshot) = 'object' AND octet_length(lesson_snapshot::text) <= 12000 AND (lesson_snapshot->>'id') IS NOT DISTINCT FROM lesson_id),
  rubric_snapshot jsonb NOT NULL CHECK (jsonb_typeof(rubric_snapshot) = 'object' AND rubric_snapshot <> '{}'::jsonb AND octet_length(rubric_snapshot::text) <= 12000),
  review_ref text NOT NULL CHECK (length(btrim(review_ref)) BETWEEN 1 AND 240),
  revoked_at timestamptz,
  UNIQUE (user_id, id),
  UNIQUE (user_id, branch_id, track_version, module_id, roadmap_revision),
  UNIQUE (user_id, branch_id, track_version, roadmap_revision, lesson_id),
  FOREIGN KEY (branch_id, track_version, module_id) REFERENCES public.atlas_curriculum_modules(branch_id, track_version, module_id)
);

CREATE TABLE public.atlas_curriculum_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  binding_id uuid NOT NULL,
  evidence_id uuid NOT NULL,
  assessment_id uuid NOT NULL REFERENCES public.atlas_studyflow_assessments(id) ON DELETE CASCADE,
  rubric_snapshot jsonb NOT NULL CHECK (jsonb_typeof(rubric_snapshot) = 'object' AND octet_length(rubric_snapshot::text) <= 12000),
  criterion_results jsonb NOT NULL CHECK (jsonb_typeof(criterion_results) = 'object' AND octet_length(criterion_results::text) <= 12000),
  review_ref text NOT NULL CHECK (length(btrim(review_ref)) BETWEEN 1 AND 240),
  -- Monotonic order, including multiple reviews in the same transaction.
  review_sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  FOREIGN KEY (user_id, binding_id) REFERENCES public.atlas_curriculum_bindings(user_id, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, evidence_id) REFERENCES public.atlas_studyflow_evidence(user_id, id) ON DELETE CASCADE
);
CREATE INDEX atlas_curriculum_reviews_latest_idx ON public.atlas_curriculum_reviews(user_id, binding_id, evidence_id, assessment_id, review_sequence DESC);

ALTER TABLE public.atlas_curriculum_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_curriculum_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_curriculum_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_curriculum_modules, public.atlas_curriculum_bindings, public.atlas_curriculum_reviews FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.atlas_curriculum_modules, public.atlas_curriculum_bindings, public.atlas_curriculum_reviews TO authenticated;
GRANT SELECT, INSERT ON public.atlas_curriculum_modules, public.atlas_curriculum_bindings, public.atlas_curriculum_reviews TO service_role;
GRANT UPDATE (revoked_at) ON public.atlas_curriculum_bindings TO service_role;
REVOKE ALL ON SEQUENCE public.atlas_curriculum_reviews_review_sequence_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SEQUENCE public.atlas_curriculum_reviews_review_sequence_seq TO service_role;
CREATE POLICY atlas_curriculum_catalog_read ON public.atlas_curriculum_modules FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
CREATE POLICY atlas_curriculum_binding_owner ON public.atlas_curriculum_bindings FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY atlas_curriculum_review_owner ON public.atlas_curriculum_reviews FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Read only. Exact rubric and lesson snapshots, current roadmap, latest evidence,
-- latest StudyFlow assessment and latest independent criterion review are all required.
-- A failed/partial review, missing prerequisite, cycle or malformed rubric fails closed.
CREATE FUNCTION public.atlas_curriculum_mastery_snapshot(_branch_id text, _track_version integer)
RETURNS TABLE(module_id text, demonstrated boolean, prerequisites_met boolean, mastered boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH RECURSIVE catalog AS (
    SELECT m.* FROM public.atlas_curriculum_modules m
    WHERE m.branch_id = _branch_id AND m.track_version = _track_version AND (SELECT auth.uid()) IS NOT NULL
  ), flow AS (
    SELECT f.* FROM public.atlas_studyflows f
    WHERE f.user_id = (SELECT auth.uid()) AND f.branch_id = _branch_id AND f.status = 'active'
  ), raw AS (
    SELECT m.module_id, EXISTS (
      SELECT 1 FROM flow f
      JOIN public.atlas_curriculum_bindings b ON b.user_id = f.user_id AND b.branch_id = f.branch_id AND b.roadmap_revision = f.revision
      CROSS JOIN LATERAL (
        SELECT e.* FROM public.atlas_studyflow_evidence e
        WHERE e.user_id = b.user_id AND e.branch_id = b.branch_id AND e.roadmap_revision = b.roadmap_revision AND e.item_id = b.lesson_id
        ORDER BY e.created_at DESC, e.id DESC LIMIT 1
      ) e
      CROSS JOIN LATERAL (
        SELECT a.* FROM public.atlas_studyflow_assessments a
        WHERE a.user_id = b.user_id AND a.branch_id = b.branch_id AND a.roadmap_revision = b.roadmap_revision AND a.evidence_id = e.id
        ORDER BY a.created_at DESC, a.id DESC LIMIT 1
      ) a
      CROSS JOIN LATERAL (
        SELECT r.* FROM public.atlas_curriculum_reviews r
        WHERE r.user_id = b.user_id AND r.binding_id = b.id AND r.evidence_id = e.id AND r.assessment_id = a.id
        ORDER BY r.review_sequence DESC LIMIT 1
      ) r
      WHERE b.track_version = m.track_version AND b.module_id = m.module_id AND b.revoked_at IS NULL
        AND b.rubric_snapshot = m.rubric AND r.rubric_snapshot = m.rubric
        AND a.decision = 'criteria_met' AND cardinality(a.remaining_gaps) = 0
        AND NOT EXISTS (SELECT 1 FROM jsonb_each(m.rubric) k WHERE k.key !~ '^[a-z0-9][a-z0-9-]{0,119}$' OR jsonb_typeof(k.value) <> 'string' OR length(btrim(k.value #>> '{}')) = 0)
        AND r.criterion_results = (SELECT jsonb_object_agg(k.key, true) FROM jsonb_each(m.rubric) k)
        AND (SELECT count(*) FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value)
             CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value)
             CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value)
             WHERE l.value->>'id' = b.lesson_id) = 1
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value)
             CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value)
             CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value)
             WHERE l.value = b.lesson_snapshot)
    ) AS demonstrated FROM catalog m
  ), dependency(module_id, required_id) AS (
    SELECT m.module_id, p.id FROM catalog m CROSS JOIN LATERAL unnest(m.prerequisites) p(id)
    UNION
    SELECT d.module_id, p.id FROM dependency d JOIN catalog m ON m.module_id = d.required_id CROSS JOIN LATERAL unnest(m.prerequisites) p(id)
  ), readiness AS (
    SELECT r.module_id, r.demonstrated, NOT EXISTS (
      SELECT 1 FROM dependency d LEFT JOIN raw prerequisite ON prerequisite.module_id = d.required_id
      WHERE d.module_id = r.module_id AND (d.required_id = r.module_id OR prerequisite.demonstrated IS DISTINCT FROM true
        OR EXISTS (SELECT 1 FROM dependency cycle WHERE cycle.module_id = d.required_id AND cycle.required_id = d.required_id))
    ) AS prerequisites_met FROM raw r
  )
  SELECT r.module_id, r.demonstrated, r.prerequisites_met, r.demonstrated AND r.prerequisites_met FROM readiness r ORDER BY r.module_id;
$$;
REVOKE ALL ON FUNCTION public.atlas_curriculum_mastery_snapshot(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_curriculum_mastery_snapshot(text, integer) TO authenticated;
