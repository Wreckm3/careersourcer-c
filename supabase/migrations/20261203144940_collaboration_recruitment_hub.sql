-- Recruitment metadata is public only where the existing teams RLS permits it.
-- Applications remain visible solely to their applicant and team managers.
ALTER TABLE public.teams
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN required_skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN recruitment_roles text[] NOT NULL DEFAULT '{}',
  ADD COLUMN recruitment_open boolean NOT NULL DEFAULT true,
  ADD COLUMN learning_branch text NOT NULL DEFAULT '',
  ADD COLUMN public_project_summary text NOT NULL DEFAULT '',
  ADD COLUMN experience_requirements text[] NOT NULL DEFAULT '{}',
  ADD COLUMN application_instructions text NOT NULL DEFAULT '';

ALTER TABLE public.team_join_requests
  ADD COLUMN preferred_role text NOT NULL DEFAULT '',
  ADD COLUMN skills text[] NOT NULL DEFAULT '{}',
  ADD COLUMN experience_level text NOT NULL DEFAULT '',
  ADD COLUMN intended_contribution text NOT NULL DEFAULT '',
  ADD COLUMN motivation text NOT NULL DEFAULT '',
  ADD COLUMN portfolio_url text,
  ADD COLUMN project_experience text NOT NULL DEFAULT '',
  ADD COLUMN availability text NOT NULL DEFAULT '';

-- The original implementation retains its rate guard, duplicate handling,
-- capacity checks and team row locking; only this wrapper may call it.
ALTER FUNCTION public.request_to_join_team(uuid) RENAME TO request_to_join_team_unchecked_recruitment;
REVOKE ALL ON FUNCTION public.request_to_join_team_unchecked_recruitment(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.request_to_join_team(_team_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_open boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'AUTHENTICATION_REQUIRED';
  END IF;
  -- Match the original lock order so simultaneous requests retain its guarantees.
  PERFORM public.lock_team_rate_limit(v_user, 'join_request');
  SELECT is_discoverable AND recruitment_open INTO v_open
  FROM public.teams WHERE id = _team_id FOR UPDATE;
  IF NOT FOUND OR NOT v_open THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'RECRUITMENT_NOT_AVAILABLE';
  END IF;
  RETURN public.request_to_join_team_unchecked_recruitment(_team_id);
END;
$$;
REVOKE ALL ON FUNCTION public.request_to_join_team(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.update_team_recruitment(
  _team_id uuid, _description text, _required_skills text[],
  _recruitment_roles text[], _recruitment_open boolean,
  _learning_branch text, _public_project_summary text,
  _experience_requirements text[], _application_instructions text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'AUTHENTICATION_REQUIRED';
  END IF;
  -- Share the admission lock so a concurrent removal cannot race authorization
  -- and closing recruitment is serialized with application submission.
  PERFORM 1 FROM public.teams WHERE id = _team_id FOR UPDATE;
  IF NOT public.is_team_manager(_team_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NOT_TEAM_MANAGER';
  END IF;
  IF _description IS NULL OR char_length(btrim(_description)) > 1000
     OR regexp_replace(_description, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR _learning_branch IS NULL OR char_length(btrim(_learning_branch)) > 80 OR _learning_branch ~ '[[:cntrl:]]'
     OR _public_project_summary IS NULL OR char_length(btrim(_public_project_summary)) > 1000
     OR regexp_replace(_public_project_summary, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR _application_instructions IS NULL OR char_length(btrim(_application_instructions)) > 1000
     OR regexp_replace(_application_instructions, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR _required_skills IS NULL OR _recruitment_roles IS NULL OR _experience_requirements IS NULL
     OR cardinality(_required_skills) > 10 OR cardinality(_recruitment_roles) > 10
     OR cardinality(_experience_requirements) > 3
     OR EXISTS (SELECT 1 FROM unnest(_experience_requirements) AS x WHERE x IS NULL OR x NOT IN ('beginner','intermediate','advanced'))
     OR EXISTS (SELECT 1 FROM unnest(_required_skills || _recruitment_roles) AS x
                WHERE x IS NULL OR char_length(btrim(x)) NOT BETWEEN 1 AND 80 OR x ~ '[[:cntrl:]]') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_RECRUITMENT_DETAILS';
  END IF;
  UPDATE public.teams SET description = btrim(_description),
    required_skills = ARRAY(SELECT btrim(x) FROM unnest(_required_skills) AS x),
    recruitment_roles = ARRAY(SELECT btrim(x) FROM unnest(_recruitment_roles) AS x),
    recruitment_open = coalesce(_recruitment_open, false),
    learning_branch = btrim(_learning_branch), public_project_summary = btrim(_public_project_summary),
    experience_requirements = _experience_requirements, application_instructions = btrim(_application_instructions),
    collaboration_version = collaboration_version + 1
  WHERE id = _team_id;
END;
$$;
REVOKE ALL ON FUNCTION public.update_team_recruitment(uuid,text,text[],text[],boolean,text,text,text[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_team_recruitment(uuid,text,text[],text[],boolean,text,text,text[],text) TO authenticated;

CREATE FUNCTION public.submit_team_application(
  _team_id uuid, _preferred_role text, _skills text[], _experience_level text,
  _intended_contribution text, _motivation text, _portfolio_url text DEFAULT NULL,
  _project_experience text DEFAULT '', _availability text DEFAULT ''
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_request uuid;
  v_portfolio text := nullif(btrim(_portfolio_url), '');
  v_team public.teams%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR coalesce((auth.jwt()->>'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'AUTHENTICATION_REQUIRED';
  END IF;
  IF _preferred_role IS NULL OR char_length(btrim(_preferred_role)) NOT BETWEEN 1 AND 80
     OR _preferred_role ~ '[[:cntrl:]]' OR _skills IS NULL OR cardinality(_skills) NOT BETWEEN 1 AND 10
     OR EXISTS (SELECT 1 FROM unnest(_skills) AS x WHERE x IS NULL OR char_length(btrim(x)) NOT BETWEEN 1 AND 80 OR x ~ '[[:cntrl:]]')
     OR _experience_level IS NULL OR _experience_level NOT IN ('beginner','intermediate','advanced')
     OR _intended_contribution IS NULL OR char_length(btrim(_intended_contribution)) NOT BETWEEN 1 AND 2000
     OR regexp_replace(_intended_contribution, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR _motivation IS NULL OR char_length(btrim(_motivation)) NOT BETWEEN 1 AND 2000
     OR regexp_replace(_motivation, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR _project_experience IS NULL OR char_length(btrim(_project_experience)) > 1000
     OR regexp_replace(_project_experience, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR _availability IS NULL OR char_length(btrim(_availability)) > 200
     OR regexp_replace(_availability, E'[\n\r\t]', '', 'g') ~ '[[:cntrl:]]'
     OR (v_portfolio IS NOT NULL AND (char_length(v_portfolio) > 1000 OR v_portfolio !~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:443)?([/?#][^[:space:]<>]*)?$' OR v_portfolio ~ '@')) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_APPLICATION_DETAILS';
  END IF;
  -- Serialize duplicate checks with other submissions and the team's admission operations.
  PERFORM public.lock_team_rate_limit(auth.uid(), 'join_request');
  SELECT * INTO v_team FROM public.teams WHERE id = _team_id FOR UPDATE;
  IF NOT FOUND OR NOT v_team.is_discoverable OR NOT v_team.recruitment_open THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'RECRUITMENT_NOT_AVAILABLE';
  END IF;
  IF (cardinality(v_team.recruitment_roles) > 0 AND NOT (btrim(_preferred_role) = ANY(v_team.recruitment_roles)))
     OR (cardinality(v_team.experience_requirements) > 0 AND NOT (_experience_level = ANY(v_team.experience_requirements))) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ROLE_OR_EXPERIENCE_NOT_AVAILABLE';
  END IF;
  IF EXISTS (SELECT 1 FROM public.team_join_requests WHERE team_id = _team_id AND requester_id = auth.uid() AND status = 'pending' AND expires_at > now()) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'APPLICATION_ALREADY_PENDING';
  END IF;
  v_request := public.request_to_join_team(_team_id);
  UPDATE public.team_join_requests SET
    preferred_role = btrim(_preferred_role),
    skills = ARRAY(SELECT btrim(x) FROM unnest(_skills) AS x),
    experience_level = _experience_level,
    intended_contribution = btrim(_intended_contribution),
    motivation = btrim(_motivation), portfolio_url = v_portfolio,
    project_experience = btrim(_project_experience), availability = btrim(_availability)
  WHERE id = v_request AND requester_id = auth.uid() AND status = 'pending';
  RETURN v_request;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_team_application(uuid,text,text[],text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_team_application(uuid,text,text[],text,text,text,text,text,text) TO authenticated;

-- Preserve the existing capacity and membership transaction while explicitly
-- preventing a manager from accepting their own outstanding request.
ALTER FUNCTION public.approve_team_join_request(uuid) RENAME TO approve_team_join_request_unchecked_self;
REVOKE ALL ON FUNCTION public.approve_team_join_request_unchecked_self(uuid) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.approve_team_join_request(_request_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_team_id uuid; v_requester_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE = '28000', MESSAGE = 'AUTHENTICATION_REQUIRED'; END IF;
  SELECT r.team_id, r.requester_id INTO v_team_id, v_requester_id FROM public.team_join_requests r WHERE r.id = _request_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'JOIN_REQUEST_NOT_FOUND'; END IF;
  PERFORM 1 FROM public.teams WHERE id = v_team_id FOR UPDATE;
  IF NOT public.is_team_manager(v_team_id) THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NOT_TEAM_MANAGER'; END IF;
  IF v_requester_id = auth.uid() THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'CANNOT_APPROVE_OWN_APPLICATION'; END IF;
  RETURN public.approve_team_join_request_unchecked_self(_request_id);
END;
$$;
REVOKE ALL ON FUNCTION public.approve_team_join_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_team_join_request(uuid) TO authenticated;

-- Expose only the identity needed for a manager's own team; no member emails.
CREATE FUNCTION public.get_team_application_usernames(_team_id uuid)
RETURNS TABLE(request_id uuid, username text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_team_manager(_team_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'NOT_TEAM_MANAGER';
  END IF;
  RETURN QUERY SELECT r.id, u.username FROM public.team_join_requests r
    LEFT JOIN public.collaboration_usernames u ON u.user_id = r.requester_id
    WHERE r.team_id = _team_id ORDER BY r.created_at DESC, r.id DESC LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.get_team_application_usernames(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_application_usernames(uuid) TO authenticated;

CREATE FUNCTION public.get_my_team_application_names()
RETURNS TABLE(request_id uuid, team_name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, t.name FROM public.team_join_requests r JOIN public.teams t ON t.id = r.team_id
  WHERE auth.uid() IS NOT NULL AND r.requester_id = auth.uid() ORDER BY r.created_at DESC, r.id DESC LIMIT 100;
$$;
REVOKE ALL ON FUNCTION public.get_my_team_application_names() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_team_application_names() TO authenticated;
