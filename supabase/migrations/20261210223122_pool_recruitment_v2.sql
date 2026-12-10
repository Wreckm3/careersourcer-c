-- Recruitment metadata is separate from private workspaces and explicitly published.
CREATE TABLE public.team_recruitment (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  headline text NOT NULL CHECK (char_length(btrim(headline)) BETWEEN 1 AND 120),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 1200),
  branch text NOT NULL CHECK (branch IN ('web-development','game-development','app-development','ai-automation','ui-ux-design','cybersecurity','freelancing','content-creation','entrepreneurship','digital-marketing','e-commerce','personal-finance','graphic-design','video-editing','blender-3d','animation','photography','music-production')),
  roles text[] NOT NULL CHECK (cardinality(roles) BETWEEN 1 AND 8 AND array_position(roles,NULL) IS NULL AND array_position(roles,'') IS NULL AND char_length(array_to_string(roles,',')) <= 647),
  showcase text NOT NULL DEFAULT '' CHECK (char_length(showcase) <= 600),
  published boolean NOT NULL DEFAULT false
);
ALTER TABLE public.team_recruitment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_recruitment FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.team_recruitment TO authenticated;
GRANT ALL ON public.team_recruitment TO service_role;

-- The caller may discover a recruiting team only if the team allows discovery,
-- has an active owner, and neither party has blocked the other.
CREATE FUNCTION pool_safety_private.recruitment_visible(target uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'is_anonymous','false')='false'
 AND EXISTS (SELECT 1 FROM public.teams t JOIN public.team_members m ON m.team_id=t.id
 WHERE t.id=target AND t.is_discoverable AND m.role='owner' AND m.status='active'
 AND pool_safety_private.card_visible(m.user_id));
$$;
REVOKE ALL ON FUNCTION pool_safety_private.recruitment_visible(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION pool_safety_private.recruitment_visible(uuid) TO authenticated;
CREATE POLICY recruitment_read ON public.team_recruitment FOR SELECT TO authenticated USING (
 coalesce(auth.jwt()->>'is_anonymous','false')='false' AND
 (public.is_team_manager(team_id) OR (published AND pool_safety_private.recruitment_visible(team_id)))
);
CREATE POLICY recruitment_insert ON public.team_recruitment FOR INSERT TO authenticated WITH CHECK (
 coalesce(auth.jwt()->>'is_anonymous','false')='false' AND public.is_team_manager(team_id)
);
CREATE POLICY recruitment_update ON public.team_recruitment FOR UPDATE TO authenticated USING (
 coalesce(auth.jwt()->>'is_anonymous','false')='false' AND public.is_team_manager(team_id)
) WITH CHECK (coalesce(auth.jwt()->>'is_anonymous','false')='false' AND public.is_team_manager(team_id));
-- Restrict updates to advert content, not its owning team.
REVOKE UPDATE ON public.team_recruitment FROM authenticated;
GRANT UPDATE(headline,description,branch,roles,showcase,published) ON public.team_recruitment TO authenticated;
ALTER TABLE public.team_join_requests ADD COLUMN requested_role text CHECK (requested_role IS NULL OR char_length(btrim(requested_role)) BETWEEN 1 AND 80),
 ADD COLUMN application_message text CHECK (application_message IS NULL OR char_length(btrim(application_message)) BETWEEN 1 AND 500);

-- Reuse the existing rate limits, duplicate handling, expiry and manager approval.
-- A failed advert check rolls back the entire request, including any new row.
CREATE FUNCTION public.apply_to_team_recruitment(_team_id uuid,_role text,_message text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid; v_ad public.team_recruitment%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' THEN
   RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='AUTHENTICATION_REQUIRED';
 END IF;
 IF _role IS NULL OR char_length(btrim(_role)) NOT BETWEEN 1 AND 80 OR _message IS NULL OR char_length(btrim(_message)) NOT BETWEEN 1 AND 500 THEN
   RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='INVALID_APPLICATION';
 END IF;
 v_id := public.request_to_join_team(_team_id);
 SELECT * INTO v_ad FROM public.team_recruitment WHERE team_id=_team_id FOR SHARE;
 IF NOT FOUND OR NOT v_ad.published OR NOT pool_safety_private.recruitment_visible(_team_id) OR NOT (btrim(_role)=ANY(v_ad.roles)) THEN
   RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='RECRUITMENT_UNAVAILABLE';
 END IF;
 UPDATE public.team_join_requests SET requested_role=btrim(_role),application_message=btrim(_message)
 WHERE id=v_id AND requester_id=auth.uid() AND status='pending' AND requested_role IS NULL;
 RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_to_team_recruitment(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_to_team_recruitment(uuid,text,text) TO authenticated;
