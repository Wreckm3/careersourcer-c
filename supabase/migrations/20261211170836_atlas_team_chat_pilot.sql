-- First team-chat pilot: project-level owner opt-in, caller-funded requests,
-- authenticated RLS context, and server-only publication of priced replies.
ALTER TABLE public.team_projects ADD COLUMN atlas_enabled_at timestamptz;
ALTER TABLE public.team_project_messages ADD COLUMN atlas_reply_to uuid REFERENCES public.team_project_messages(id) ON DELETE CASCADE;
ALTER TABLE public.team_project_messages ADD CONSTRAINT team_atlas_reply_not_self CHECK (atlas_reply_to IS NULL OR atlas_reply_to <> id);
CREATE UNIQUE INDEX team_atlas_one_reply ON public.team_project_messages(atlas_reply_to) WHERE atlas_reply_to IS NOT NULL;

-- The existing team message RPC inserts only human messages; no new client DML grants.
CREATE FUNCTION public.set_team_atlas_enabled(_project_id uuid, _enabled boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_team uuid;
BEGIN
  IF auth.uid() IS NULL OR _enabled IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='TEAM_OWNER_REQUIRED';
  END IF;
  SELECT team_id INTO v_team FROM public.team_projects WHERE id=_project_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='TEAM_OWNER_REQUIRED'; END IF;
  PERFORM id FROM public.teams WHERE id=v_team FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM public.team_members WHERE team_id=v_team AND user_id=auth.uid() AND role='owner' AND status='active') THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='TEAM_OWNER_REQUIRED';
  END IF;
  UPDATE public.team_projects SET atlas_enabled_at=CASE WHEN _enabled THEN coalesce(atlas_enabled_at,clock_timestamp()) ELSE NULL END
  WHERE id=_project_id AND team_id=v_team AND status<>'archived';
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='PROJECT_UNAVAILABLE'; END IF;
  RETURN _enabled;
END;
$$;
REVOKE ALL ON FUNCTION public.set_team_atlas_enabled(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_team_atlas_enabled(uuid,boolean) TO authenticated;

-- SECURITY INVOKER: all project, message, task and milestone reads retain existing RLS.
-- No user profiles, personal StudyFlows, private mentorship, attachments or contribution evidence.
CREATE FUNCTION public.get_team_atlas_context(_message_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'enabledAt',p.atlas_enabled_at,
    'question',btrim(regexp_replace(m.body,'^[[:space:]]*@atlas[[:space:]]+','','i')),
    'project',jsonb_build_object('name',left(p.name,120),'description',left(p.description,500),'objectives',left(p.objectives,500),'status',p.status),
    'tasks',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (
      SELECT left(t.title,160) AS title,left(t.description,240) AS description,t.status,t.priority,t.due_at,(t.assignee_id IS NOT NULL) AS assigned
      FROM public.team_project_tasks t WHERE t.project_id=p.id AND t.team_id=p.team_id
      ORDER BY CASE WHEN t.status='blocked' THEN 0 WHEN t.status='completed' THEN 2 ELSE 1 END,t.updated_at DESC,t.id LIMIT 8
    ) t),'[]'::jsonb),
    'milestones',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (
      SELECT left(s.title,160) AS title,left(s.description,200) AS description,s.status,s.due_at
      FROM public.team_project_milestones s WHERE s.project_id=p.id AND s.team_id=p.team_id
      ORDER BY s.due_at NULLS LAST,s.id LIMIT 5
    ) s),'[]'::jsonb),
    'recentChat',coalesce((SELECT jsonb_agg(jsonb_build_object('speaker',CASE WHEN h.atlas_reply_to IS NOT NULL THEN 'Atlas' ELSE 'Team member' END,'body',left(h.body,450)) ORDER BY h.created_at,h.id) FROM (
      SELECT h.id,h.atlas_reply_to,h.body,h.created_at FROM public.team_project_messages h
      WHERE h.team_id=p.team_id AND h.project_id=p.id AND h.created_at>=p.atlas_enabled_at AND (h.created_at,h.id)<(m.created_at,m.id)
      ORDER BY h.created_at DESC,h.id DESC LIMIT 8
    ) h),'[]'::jsonb)
  )
  FROM public.team_project_messages m JOIN public.team_projects p ON p.id=m.project_id AND p.team_id=m.team_id
  WHERE m.id=_message_id AND m.author_id=auth.uid() AND m.atlas_reply_to IS NULL
    AND public.is_active_team_member(m.team_id) AND p.status<>'archived' AND p.atlas_enabled_at IS NOT NULL
    AND m.created_at>=p.atlas_enabled_at AND char_length(m.body)<=2000
    AND m.body ~* '^[[:space:]]*@atlas[[:space:]]+[^[:space:]]'
    AND NOT EXISTS (SELECT 1 FROM public.team_project_messages r WHERE r.atlas_reply_to=m.id);
$$;
REVOKE ALL ON FUNCTION public.get_team_atlas_context(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_team_atlas_context(uuid) TO authenticated;

-- Only the Edge Function's service role can publish. Recheck current membership,
-- epoch and priced settlement; do not allow stale results after disable/re-enable.
CREATE FUNCTION public.publish_team_atlas_reply(_message_id uuid,_actor_id uuid,_enabled_at timestamptz,_request_uuid uuid,_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_source public.team_project_messages%ROWTYPE; v_reply uuid;
BEGIN
  IF _actor_id IS NULL OR _enabled_at IS NULL OR _body IS NULL OR char_length(btrim(_body)) NOT BETWEEN 1 AND 4000 THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='INVALID_ATLAS_REPLY';
  END IF;
  SELECT * INTO v_source FROM public.team_project_messages WHERE id=_message_id AND author_id=_actor_id AND atlas_reply_to IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='ATLAS_SOURCE_UNAVAILABLE'; END IF;
  PERFORM id FROM public.teams WHERE id=v_source.team_id FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.team_members WHERE team_id=v_source.team_id AND user_id=_actor_id AND status='active') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='ATLAS_SOURCE_UNAVAILABLE';
  END IF;
  PERFORM id FROM public.team_projects WHERE id=v_source.project_id AND team_id=v_source.team_id AND status<>'archived' AND atlas_enabled_at=_enabled_at FOR UPDATE;
  IF NOT FOUND OR v_source.created_at<_enabled_at OR char_length(v_source.body)>2000 OR v_source.body !~* '^[[:space:]]*@atlas[[:space:]]+[^[:space:]]' THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='ATLAS_SOURCE_UNAVAILABLE';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.atlas_usage_requests WHERE id=_request_uuid AND request_id=_message_id::text AND user_id=_actor_id AND status='settled' AND reconciliation='provider_usage_priced') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='ATLAS_REPLY_NOT_SETTLED';
  END IF;
  INSERT INTO public.team_project_messages(team_id,project_id,author_id,body,atlas_reply_to)
  VALUES(v_source.team_id,v_source.project_id,_actor_id,btrim(_body),_message_id)
  ON CONFLICT (atlas_reply_to) WHERE atlas_reply_to IS NOT NULL DO NOTHING RETURNING id INTO v_reply;
  IF v_reply IS NULL THEN SELECT id INTO v_reply FROM public.team_project_messages WHERE atlas_reply_to=_message_id; END IF;
  RETURN v_reply;
END;
$$;
REVOKE ALL ON FUNCTION public.publish_team_atlas_reply(uuid,uuid,timestamptz,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_team_atlas_reply(uuid,uuid,timestamptz,uuid,text) TO service_role;
