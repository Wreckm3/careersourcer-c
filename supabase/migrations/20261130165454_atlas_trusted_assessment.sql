-- No reviewer assignments or live curriculum are created by this migration.
CREATE SCHEMA IF NOT EXISTS atlas_review_private;
REVOKE ALL ON SCHEMA atlas_review_private FROM PUBLIC, anon, authenticated;

CREATE TABLE atlas_review_private.reviewer_permissions (
  reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id text NOT NULL,
  track_version integer NOT NULL CHECK (track_version > 0),
  can_register boolean NOT NULL DEFAULT false,
  can_bind boolean NOT NULL DEFAULT false,
  can_review boolean NOT NULL DEFAULT false,
  revoked_at timestamptz,
  PRIMARY KEY (reviewer_id, branch_id, track_version)
);
ALTER TABLE atlas_review_private.reviewer_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON atlas_review_private.reviewer_permissions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON atlas_review_private.reviewer_permissions TO service_role;
GRANT USAGE ON SCHEMA atlas_review_private TO service_role;

CREATE TABLE atlas_review_private.reviewer_learners (
 reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 learner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 branch_id text NOT NULL, track_version integer NOT NULL,
 revoked_at timestamptz,
 PRIMARY KEY (reviewer_id,learner_id,branch_id,track_version),
 FOREIGN KEY (reviewer_id,branch_id,track_version) REFERENCES atlas_review_private.reviewer_permissions(reviewer_id,branch_id,track_version)
);
ALTER TABLE atlas_review_private.reviewer_learners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON atlas_review_private.reviewer_learners FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT,INSERT,UPDATE ON atlas_review_private.reviewer_learners TO service_role;

CREATE TABLE atlas_review_private.version_registrations (
  branch_id text NOT NULL,
  track_version integer NOT NULL,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id),
  review_ref text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (branch_id, track_version)
);
ALTER TABLE atlas_review_private.version_registrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON atlas_review_private.version_registrations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON atlas_review_private.version_registrations TO service_role;

CREATE TABLE atlas_review_private.review_attestations (
  review_id uuid PRIMARY KEY REFERENCES public.atlas_curriculum_reviews(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id),
  request_id uuid NOT NULL UNIQUE,
  results jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE atlas_review_private.binding_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 binding_id uuid NOT NULL REFERENCES public.atlas_curriculum_bindings(id) ON DELETE CASCADE,
 reviewer_id uuid NOT NULL REFERENCES auth.users(id),
 action text NOT NULL CHECK(action IN ('bound','revoked')),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE atlas_review_private.binding_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON atlas_review_private.binding_audit FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON atlas_review_private.binding_audit TO service_role;
ALTER TABLE public.atlas_curriculum_reviews ADD COLUMN trusted_review boolean NOT NULL DEFAULT false;
ALTER TABLE public.atlas_curriculum_reviews ADD COLUMN structured_results jsonb;
CREATE UNIQUE INDEX atlas_trusted_review_one_per_assessment ON public.atlas_curriculum_reviews(binding_id,evidence_id,assessment_id) WHERE trusted_review;
ALTER TABLE atlas_review_private.review_attestations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON atlas_review_private.review_attestations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON atlas_review_private.review_attestations TO service_role;

-- Only the validated functions below may write the authoritative foundation.
REVOKE INSERT ON public.atlas_curriculum_modules, public.atlas_curriculum_bindings, public.atlas_curriculum_reviews FROM service_role;
REVOKE UPDATE (revoked_at) ON public.atlas_curriculum_bindings FROM service_role;

-- Evidence and assessments are append-only for the application service. An
-- in-place update could change work beneath an existing review; deleting the
-- newest row could make an older reviewed attempt appear current again.
-- Account deletion continues through the existing auth.users FK cascades.
REVOKE UPDATE, DELETE, TRUNCATE ON public.atlas_studyflow_evidence, public.atlas_studyflow_assessments FROM service_role;

CREATE FUNCTION atlas_review_private.authorized(_branch text, _version integer, _capability text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM 1 FROM atlas_review_private.reviewer_permissions p
  WHERE p.reviewer_id = (SELECT auth.uid()) AND p.branch_id = _branch
    AND p.track_version = _version AND p.revoked_at IS NULL
    AND CASE _capability WHEN 'register' THEN p.can_register WHEN 'bind' THEN p.can_bind
      WHEN 'review' THEN p.can_review ELSE false END
 FOR SHARE;
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION atlas_review_private.authorized(text,integer,text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION atlas_review_private.assigned(_learner uuid, _branch text, _version integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM 1 FROM atlas_review_private.reviewer_learners a WHERE a.reviewer_id=(SELECT auth.uid()) AND a.learner_id=_learner
   AND a.branch_id=_branch AND a.track_version=_version AND a.revoked_at IS NULL FOR SHARE;
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION atlas_review_private.assigned(uuid,text,integer) FROM PUBLIC, anon, authenticated, service_role;

-- Taking the same flow-row lock on every evidence/assessment insert orders it
-- against a review, roadmap update and binding revocation. Sequence values are
-- allocated after obtaining the lock, including concurrent transactions.
CREATE SEQUENCE atlas_review_private.change_sequence;
ALTER TABLE public.atlas_studyflow_evidence ADD COLUMN trusted_order bigint;
ALTER TABLE public.atlas_studyflow_assessments ADD COLUMN trusted_order bigint;
CREATE FUNCTION atlas_review_private.order_flow_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 PERFORM 1 FROM public.atlas_studyflows f WHERE f.user_id = NEW.user_id AND f.branch_id = NEW.branch_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'StudyFlow not found'; END IF;
 NEW.trusted_order := nextval('atlas_review_private.change_sequence'::regclass);
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION atlas_review_private.order_flow_write() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER trusted_order_evidence BEFORE INSERT ON public.atlas_studyflow_evidence FOR EACH ROW EXECUTE FUNCTION atlas_review_private.order_flow_write();
CREATE TRIGGER trusted_order_assessment BEFORE INSERT ON public.atlas_studyflow_assessments FOR EACH ROW EXECUTE FUNCTION atlas_review_private.order_flow_write();

-- Preserve the StudyFlow response shape while matching authoritative recency.
CREATE OR REPLACE FUNCTION public.atlas_studyflow_mastery_snapshot(_branch_id text, _revision integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 WITH latest_evidence AS (
  SELECT DISTINCT ON(e.item_id) e.* FROM public.atlas_studyflow_evidence e
  WHERE e.user_id=(SELECT auth.uid()) AND e.branch_id=_branch_id AND e.roadmap_revision=_revision
  ORDER BY e.item_id,e.trusted_order DESC NULLS LAST,e.created_at DESC,e.id DESC
 ), latest_assessments AS (
  SELECT a.* FROM latest_evidence e CROSS JOIN LATERAL (
   SELECT assessment.* FROM public.atlas_studyflow_assessments assessment
   WHERE assessment.user_id=e.user_id AND assessment.evidence_id=e.id AND assessment.branch_id=e.branch_id AND assessment.roadmap_revision=e.roadmap_revision
   ORDER BY assessment.trusted_order DESC NULLS LAST,assessment.created_at DESC,assessment.id DESC LIMIT 1
  ) a
 ) SELECT jsonb_build_object('evidence',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.trusted_order DESC NULLS LAST,e.created_at DESC,e.id DESC) FROM latest_evidence e),'[]'::jsonb),
   'assessments',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.trusted_order DESC NULLS LAST,a.created_at DESC,a.id DESC) FROM latest_assessments a),'[]'::jsonb));
$$;

CREATE FUNCTION public.atlas_register_curriculum_version(_branch text, _version integer, _modules jsonb, _review_ref text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE m jsonb; c jsonb; mid text; ids text[]; prereqs text[]; rubric jsonb;
BEGIN
 IF NOT atlas_review_private.authorized(_branch,_version,'register') THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF _branch IS NULL OR _branch !~ '^[a-z0-9][a-z0-9-]{0,119}$' OR _version IS NULL OR _version <= 0 OR _review_ref IS NULL OR length(btrim(_review_ref)) NOT BETWEEN 1 AND 240
   OR jsonb_typeof(_modules) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid curriculum version'; END IF;
 IF jsonb_array_length(_modules) NOT BETWEEN 1 AND 200 OR octet_length(_modules::text)>1000000 THEN RAISE EXCEPTION 'Invalid curriculum version'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_branch || ':' || _version::text, 0));
 IF EXISTS (SELECT 1 FROM public.atlas_curriculum_modules WHERE branch_id=_branch AND track_version=_version) THEN RAISE EXCEPTION 'Curriculum version exists'; END IF;
 SELECT array_agg(x->>'moduleId') INTO ids FROM jsonb_array_elements(_modules) x;
 IF array_position(ids,NULL) IS NOT NULL OR cardinality(ids) <> (SELECT count(DISTINCT v) FROM unnest(ids) v) THEN RAISE EXCEPTION 'Duplicate module'; END IF;
 FOR m IN SELECT value FROM jsonb_array_elements(_modules) LOOP
  mid := m->>'moduleId';
  IF jsonb_typeof(m) IS DISTINCT FROM 'object' OR NOT (m ?& ARRAY['moduleId','criteria','prerequisites']) OR (m - ARRAY['moduleId','criteria','prerequisites']) <> '{}'::jsonb
    OR jsonb_typeof(m->'moduleId') IS DISTINCT FROM 'string' OR mid IS NULL OR mid !~ '^[a-z0-9][a-z0-9-]{0,79}$' OR jsonb_typeof(m->'criteria') IS DISTINCT FROM 'array'
    OR jsonb_typeof(m->'prerequisites') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid module'; END IF;
  IF jsonb_array_length(m->'criteria') NOT BETWEEN 1 AND 40 OR jsonb_array_length(m->'prerequisites') > 20 THEN RAISE EXCEPTION 'Invalid module'; END IF;
  SELECT array_agg(value #>> '{}') INTO prereqs FROM jsonb_array_elements(m->'prerequisites');
  prereqs := coalesce(prereqs, ARRAY[]::text[]);
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(m->'prerequisites') p WHERE jsonb_typeof(p) <> 'string')
    OR cardinality(prereqs) <> (SELECT count(DISTINCT v) FROM unnest(prereqs) v)
    OR EXISTS (SELECT 1 FROM unnest(prereqs) p WHERE p = mid OR NOT p = ANY(ids)) THEN RAISE EXCEPTION 'Invalid prerequisites'; END IF;
  rubric := '{}'::jsonb;
  FOR c IN SELECT value FROM jsonb_array_elements(m->'criteria') LOOP
    IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR NOT (c ?& ARRAY['criterionId','description']) OR (c - ARRAY['criterionId','description']) <> '{}'::jsonb
      OR jsonb_typeof(c->'criterionId') IS DISTINCT FROM 'string' OR (c->>'criterionId') IS NULL OR (c->>'criterionId') !~ '^[a-z0-9][a-z0-9-]{0,79}$' OR jsonb_typeof(c->'description') IS DISTINCT FROM 'string'
      OR length(btrim(c->>'description')) NOT BETWEEN 10 AND 600 OR (c->>'description') !~ '[[:alpha:]]'
      OR rubric ? (c->>'criterionId') THEN RAISE EXCEPTION 'Invalid criterion'; END IF;
    IF EXISTS (SELECT 1 FROM public.atlas_curriculum_modules existing
      WHERE existing.branch_id=_branch AND existing.track_version=_version AND existing.rubric ? (c->>'criterionId'))
      THEN RAISE EXCEPTION 'Duplicate criterion in version'; END IF;
    rubric := rubric || jsonb_build_object(c->>'criterionId',btrim(c->>'description'));
  END LOOP;
  INSERT INTO public.atlas_curriculum_modules(branch_id,track_version,module_id,rubric,prerequisites,review_ref)
    VALUES (_branch,_version,mid,rubric,prereqs,btrim(_review_ref));
 END LOOP;
 IF EXISTS (WITH RECURSIVE edges(src,dst) AS (
   SELECT module_id, unnest(prerequisites) FROM public.atlas_curriculum_modules WHERE branch_id=_branch AND track_version=_version
   UNION SELECT e.src, unnest(m.prerequisites) FROM edges e JOIN public.atlas_curriculum_modules m
     ON m.branch_id=_branch AND m.track_version=_version AND m.module_id=e.dst
 ) SELECT 1 FROM edges WHERE src=dst) THEN RAISE EXCEPTION 'Curriculum cycle'; END IF;
 INSERT INTO atlas_review_private.version_registrations VALUES (_branch,_version,auth.uid(),btrim(_review_ref),now());
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_register_curriculum_version(text,integer,jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_register_curriculum_version(text,integer,jsonb,text) TO authenticated;

CREATE FUNCTION public.atlas_bind_curriculum_lesson(_learner uuid, _branch text, _version integer, _module text, _revision integer, _lesson_id text, _review_ref text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE f public.atlas_studyflows%ROWTYPE; m public.atlas_curriculum_modules%ROWTYPE; lesson jsonb; n integer; binding_id uuid;
BEGIN
 IF _learner = auth.uid() THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 -- Acquire permission before assignment before flow, in separate statements.
 -- SQL expression evaluation order must not determine row-lock ordering.
 IF NOT atlas_review_private.authorized(_branch,_version,'bind') THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.assigned(_learner,_branch,_version) THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF _learner IS NULL OR _review_ref IS NULL OR length(btrim(_review_ref)) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Invalid review reference'; END IF;
 SELECT * INTO f FROM public.atlas_studyflows WHERE user_id=_learner AND branch_id=_branch FOR UPDATE;
 SELECT * INTO m FROM public.atlas_curriculum_modules WHERE branch_id=_branch AND track_version=_version AND module_id=_module;
 IF f.user_id IS NULL OR f.status <> 'active' OR f.revision <> _revision OR m.module_id IS NULL OR NOT EXISTS
   (SELECT 1 FROM atlas_review_private.version_registrations WHERE branch_id=_branch AND track_version=_version)
   THEN RAISE EXCEPTION 'Stale or unregistered binding'; END IF;
 SELECT count(*), (array_agg(l.value))[1] INTO n, lesson FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value)
   CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value)
   CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value) WHERE l.value->>'id'=_lesson_id;
 IF n <> 1 THEN RAISE EXCEPTION 'Lesson missing or ambiguous'; END IF;
 INSERT INTO public.atlas_curriculum_bindings(user_id,branch_id,track_version,module_id,roadmap_revision,lesson_id,lesson_snapshot,rubric_snapshot,review_ref)
 VALUES (_learner,_branch,_version,_module,_revision,_lesson_id,lesson,m.rubric,btrim(_review_ref)) RETURNING id INTO binding_id;
 INSERT INTO atlas_review_private.binding_audit(binding_id,reviewer_id,action) VALUES(binding_id,auth.uid(),'bound');
 RETURN binding_id;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_bind_curriculum_lesson(uuid,text,integer,text,integer,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_bind_curriculum_lesson(uuid,text,integer,text,integer,text,text) TO authenticated;

CREATE FUNCTION public.atlas_revoke_curriculum_binding(_binding uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b public.atlas_curriculum_bindings%ROWTYPE;
BEGIN
 SELECT * INTO b FROM public.atlas_curriculum_bindings WHERE id=_binding;
 IF b.id IS NULL OR b.user_id=auth.uid() THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.authorized(b.branch_id,b.track_version,'bind') THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.assigned(b.user_id,b.branch_id,b.track_version) THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.atlas_studyflows WHERE user_id=b.user_id AND branch_id=b.branch_id FOR UPDATE;
 UPDATE public.atlas_curriculum_bindings SET revoked_at=clock_timestamp() WHERE id=_binding AND revoked_at IS NULL;
 IF FOUND THEN INSERT INTO atlas_review_private.binding_audit(binding_id,reviewer_id,action) VALUES(_binding,auth.uid(),'revoked'); END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_revoke_curriculum_binding(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_revoke_curriculum_binding(uuid) TO authenticated;

-- Reviewer sees only the evidence explicitly selected for a scoped binding.
CREATE FUNCTION public.atlas_reviewer_evidence(_binding uuid, _evidence uuid, _assessment uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b public.atlas_curriculum_bindings%ROWTYPE; result jsonb;
BEGIN
 SELECT * INTO b FROM public.atlas_curriculum_bindings WHERE id=_binding;
 IF b.id IS NULL OR b.revoked_at IS NOT NULL OR b.user_id=auth.uid() THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.authorized(b.branch_id,b.track_version,'review') THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.assigned(b.user_id,b.branch_id,b.track_version) THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 -- Binding revocation uses this same flow lock. Re-read after acquiring it so
 -- evidence is not disclosed from a binding revoked while this call waited.
 PERFORM 1 FROM public.atlas_studyflows f WHERE f.user_id=b.user_id AND f.branch_id=b.branch_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Evidence unavailable'; END IF;
 SELECT * INTO b FROM public.atlas_curriculum_bindings WHERE id=_binding;
 IF b.id IS NULL OR b.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('rubric',b.rubric_snapshot,'lesson',b.lesson_snapshot,'evidence',e.evidence_text,
   'assessment',jsonb_build_object('decision',a.decision,'feedback',a.feedback,'remainingGaps',a.remaining_gaps,'nextStep',a.next_step)) INTO result
 FROM public.atlas_studyflow_evidence e JOIN public.atlas_studyflow_assessments a ON a.evidence_id=e.id AND a.user_id=e.user_id
 WHERE e.id=_evidence AND a.id=_assessment AND e.user_id=b.user_id AND e.branch_id=b.branch_id AND e.roadmap_revision=b.roadmap_revision AND e.item_id=b.lesson_id
 AND a.branch_id=b.branch_id AND a.roadmap_revision=b.roadmap_revision;
 IF result IS NULL THEN RAISE EXCEPTION 'Evidence unavailable'; END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_reviewer_evidence(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_reviewer_evidence(uuid,uuid,uuid) TO authenticated;

CREATE FUNCTION public.atlas_review_curriculum_evidence(_binding uuid, _evidence uuid, _assessment uuid, _request_id uuid, _results jsonb, _review_ref text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b public.atlas_curriculum_bindings%ROWTYPE; f public.atlas_studyflows%ROWTYPE;
 e public.atlas_studyflow_evidence%ROWTYPE; a public.atlas_studyflow_assessments%ROWTYPE;
 item jsonb; key text; decision text; seen text[] := ARRAY[]::text[]; bools jsonb := '{}'::jsonb; review_id uuid; lesson_count integer;
BEGIN
 SELECT * INTO b FROM public.atlas_curriculum_bindings WHERE id=_binding;
 IF b.id IS NULL OR b.user_id=auth.uid() THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.authorized(b.branch_id,b.track_version,'review') THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 IF NOT atlas_review_private.assigned(b.user_id,b.branch_id,b.track_version) THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO f FROM public.atlas_studyflows WHERE user_id=b.user_id AND branch_id=b.branch_id FOR UPDATE;
 SELECT * INTO b FROM public.atlas_curriculum_bindings WHERE id=_binding;
 SELECT * INTO e FROM public.atlas_studyflow_evidence WHERE user_id=b.user_id AND branch_id=b.branch_id AND roadmap_revision=b.roadmap_revision AND item_id=b.lesson_id
 ORDER BY trusted_order DESC NULLS LAST, created_at DESC, id DESC LIMIT 1;
 SELECT * INTO a FROM public.atlas_studyflow_assessments WHERE user_id=b.user_id AND branch_id=b.branch_id AND roadmap_revision=b.roadmap_revision AND evidence_id=e.id
 ORDER BY trusted_order DESC NULLS LAST, created_at DESC, id DESC LIMIT 1;
 SELECT count(*) INTO lesson_count FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value)
 CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value) CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value)
 WHERE l.value->>'id' = b.lesson_id;
 IF f.status IS DISTINCT FROM 'active' OR f.revision IS DISTINCT FROM b.roadmap_revision OR b.revoked_at IS NOT NULL
   OR e.id IS DISTINCT FROM _evidence OR a.id IS DISTINCT FROM _assessment OR lesson_count <> 1
   OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value)
    CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value) CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value) WHERE l.value=b.lesson_snapshot)
   OR NOT EXISTS (SELECT 1 FROM public.atlas_curriculum_modules m WHERE m.branch_id=b.branch_id AND m.track_version=b.track_version AND m.module_id=b.module_id AND m.rubric=b.rubric_snapshot)
   THEN RAISE EXCEPTION 'Stale review target'; END IF;
 IF _request_id IS NULL OR _review_ref IS NULL OR length(btrim(_review_ref)) NOT BETWEEN 1 AND 240 OR jsonb_typeof(_results) IS DISTINCT FROM 'array'
   THEN RAISE EXCEPTION 'Invalid criterion results'; END IF;
 IF jsonb_array_length(_results) <> (SELECT count(*) FROM jsonb_object_keys(b.rubric_snapshot)) OR octet_length(_results::text) > 12000 THEN RAISE EXCEPTION 'Invalid criterion results'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_results) LOOP
  key:=item->>'criterionId'; decision:=item->>'decision';
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR NOT (item ?& ARRAY['criterionId','decision','supportingEvidence','identifiedGaps','recommendedCorrectivePractice'])
   OR (item - ARRAY['criterionId','decision','supportingEvidence','identifiedGaps','recommendedCorrectivePractice']) <> '{}'::jsonb
   OR jsonb_typeof(item->'criterionId') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'decision') IS DISTINCT FROM 'string'
   OR key IS NULL OR NOT b.rubric_snapshot ? key OR key=ANY(seen) OR decision IS NULL OR decision NOT IN ('met','not_met','insufficient_evidence')
   OR jsonb_typeof(item->'supportingEvidence') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'identifiedGaps') IS DISTINCT FROM 'string'
   OR jsonb_typeof(item->'recommendedCorrectivePractice') IS DISTINCT FROM 'string'
   OR length(item->>'supportingEvidence')>1000 OR length(item->>'identifiedGaps')>1000 OR length(item->>'recommendedCorrectivePractice')>1000
   OR (decision='met' AND (length(btrim(item->>'supportingEvidence'))=0 OR position(btrim(item->>'supportingEvidence') IN e.evidence_text)=0))
   OR (decision<>'met' AND (length(btrim(item->>'identifiedGaps'))=0 OR length(btrim(item->>'recommendedCorrectivePractice'))=0))
   THEN RAISE EXCEPTION 'Invalid criterion result'; END IF;
  seen:=array_append(seen,key); bools:=bools || jsonb_build_object(key,decision='met');
 END LOOP;
 INSERT INTO public.atlas_curriculum_reviews(user_id,binding_id,evidence_id,assessment_id,rubric_snapshot,criterion_results,review_ref,trusted_review,structured_results)
 VALUES(b.user_id,b.id,e.id,a.id,b.rubric_snapshot,bools,btrim(_review_ref),true,_results) RETURNING id INTO review_id;
 INSERT INTO atlas_review_private.review_attestations(review_id,reviewer_id,request_id,results) VALUES(review_id,auth.uid(),_request_id,_results);
 RETURN review_id;
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_review_curriculum_evidence(uuid,uuid,uuid,uuid,jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.atlas_review_curriculum_evidence(uuid,uuid,uuid,uuid,jsonb,text) TO authenticated;

-- Legacy service-authored boolean reviews remain visible for audit but cannot
-- establish mastery: only an authorized, structured review may do that.
CREATE OR REPLACE FUNCTION public.atlas_curriculum_mastery_snapshot(_branch_id text, _track_version integer)
RETURNS TABLE(module_id text, demonstrated boolean, prerequisites_met boolean, mastered boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 WITH RECURSIVE catalog AS (
  SELECT m.* FROM public.atlas_curriculum_modules m WHERE m.branch_id=_branch_id AND m.track_version=_track_version AND (SELECT auth.uid()) IS NOT NULL
 ), flow AS (
  SELECT f.* FROM public.atlas_studyflows f WHERE f.user_id=(SELECT auth.uid()) AND f.branch_id=_branch_id AND f.status='active'
 ), raw AS (
  SELECT m.module_id, EXISTS (
   SELECT 1 FROM flow f JOIN public.atlas_curriculum_bindings b ON b.user_id=f.user_id AND b.branch_id=f.branch_id AND b.roadmap_revision=f.revision
   CROSS JOIN LATERAL (SELECT e.* FROM public.atlas_studyflow_evidence e WHERE e.user_id=b.user_id AND e.branch_id=b.branch_id AND e.roadmap_revision=b.roadmap_revision AND e.item_id=b.lesson_id ORDER BY e.trusted_order DESC NULLS LAST,e.created_at DESC,e.id DESC LIMIT 1) e
   CROSS JOIN LATERAL (SELECT a.* FROM public.atlas_studyflow_assessments a WHERE a.user_id=b.user_id AND a.branch_id=b.branch_id AND a.roadmap_revision=b.roadmap_revision AND a.evidence_id=e.id ORDER BY a.trusted_order DESC NULLS LAST,a.created_at DESC,a.id DESC LIMIT 1) a
   CROSS JOIN LATERAL (SELECT r.* FROM public.atlas_curriculum_reviews r WHERE r.user_id=b.user_id AND r.binding_id=b.id AND r.evidence_id=e.id AND r.assessment_id=a.id ORDER BY r.review_sequence DESC LIMIT 1) r
   WHERE b.track_version=m.track_version AND b.module_id=m.module_id AND b.revoked_at IS NULL AND b.rubric_snapshot=m.rubric AND r.rubric_snapshot=m.rubric
    AND r.trusted_review AND r.structured_results IS NOT NULL AND a.decision='criteria_met' AND cardinality(a.remaining_gaps)=0
    AND NOT EXISTS (SELECT 1 FROM jsonb_each(m.rubric) k WHERE k.key !~ '^[a-z0-9][a-z0-9-]{0,119}$' OR jsonb_typeof(k.value)<>'string' OR length(btrim(k.value #>> '{}'))=0)
    AND r.criterion_results=(SELECT jsonb_object_agg(k.key,true) FROM jsonb_each(m.rubric) k)
    AND (SELECT count(*) FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value) CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value) CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value) WHERE l.value->>'id'=b.lesson_id)=1
    AND EXISTS (SELECT 1 FROM jsonb_array_elements(f.active_roadmap->'objectives') o(value) CROSS JOIN LATERAL jsonb_array_elements(o.value->'stages') s(value) CROSS JOIN LATERAL jsonb_array_elements(s.value->'lessons') l(value) WHERE l.value=b.lesson_snapshot)
  ) AS demonstrated FROM catalog m
 ), dependency(module_id,required_id) AS (
  SELECT m.module_id,p.id FROM catalog m CROSS JOIN LATERAL unnest(m.prerequisites) p(id)
  UNION SELECT d.module_id,p.id FROM dependency d JOIN catalog m ON m.module_id=d.required_id CROSS JOIN LATERAL unnest(m.prerequisites) p(id)
 ), readiness AS (
  SELECT r.module_id,r.demonstrated, NOT EXISTS (
   SELECT 1 FROM dependency d LEFT JOIN raw prerequisite ON prerequisite.module_id=d.required_id
   WHERE d.module_id=r.module_id AND (d.required_id=r.module_id OR prerequisite.demonstrated IS DISTINCT FROM true
    OR EXISTS (SELECT 1 FROM dependency cycle WHERE cycle.module_id=d.required_id AND cycle.required_id=d.required_id))
  ) AS prerequisites_met FROM raw r
 ) SELECT r.module_id,r.demonstrated,r.prerequisites_met,r.demonstrated AND r.prerequisites_met FROM readiness r ORDER BY r.module_id;
$$;
