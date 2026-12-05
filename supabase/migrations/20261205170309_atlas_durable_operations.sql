-- Opaque request fingerprints; never store learner prompts here. A claimed
-- identity is never automatically reclaimed, including after process death.
CREATE TABLE public.atlas_operations (
  operation_id text PRIMARY KEY CHECK (length(operation_id) BETWEEN 1 AND 120),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('chat', 'studyflow_generate', 'studyflow_revise', 'studyflow_assess', 'team_task')),
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
CREATE INDEX atlas_operations_user_created_idx ON public.atlas_operations(user_id, created_at DESC, operation_id);
ALTER TABLE public.atlas_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atlas_operations FROM PUBLIC, anon, authenticated, service_role;

-- Only the trusted handler supplies the verified user and server-computed
-- digest. INSERT's unique constraint is the cross-instance dispatch claim.
CREATE FUNCTION public.atlas_claim_operation(_user_id uuid, _operation_id text, _kind text, _payload_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE existing public.atlas_operations%ROWTYPE;
BEGIN
  IF _user_id IS NULL OR _operation_id IS NULL OR length(_operation_id) NOT BETWEEN 1 AND 120 OR _kind IS NULL
     OR _kind NOT IN ('chat', 'studyflow_generate', 'studyflow_revise', 'studyflow_assess', 'team_task')
     OR _payload_hash IS NULL OR _payload_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_ATLAS_OPERATION';
  END IF;
  INSERT INTO public.atlas_operations(operation_id, user_id, kind, payload_hash)
  VALUES (_operation_id, _user_id, _kind, _payload_hash)
  ON CONFLICT (operation_id) DO NOTHING;
  IF FOUND THEN RETURN 'claimed'; END IF;
  SELECT * INTO existing FROM public.atlas_operations WHERE operation_id = _operation_id;
  IF NOT FOUND OR existing.user_id <> _user_id OR existing.kind <> _kind
     OR existing.payload_hash <> _payload_hash THEN
    RETURN 'identity_conflict';
  END IF;
  RETURN 'duplicate';
END;
$$;
REVOKE ALL ON FUNCTION public.atlas_claim_operation(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_claim_operation(uuid,text,text,text) TO service_role;

-- Status is accounting state only. A settled charge is not proof of delivery,
-- and no output, input, fingerprint or another account's data is returned.
CREATE FUNCTION public.atlas_my_operations()
RETURNS TABLE(operation_id text, kind text, created_at timestamptz, accounting_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT operation.operation_id, operation.kind, operation.created_at,
    COALESCE(request.status, 'pending')::text
  FROM public.atlas_operations AS operation
  LEFT JOIN public.atlas_usage_requests AS request
    ON request.user_id = operation.user_id AND request.request_id = operation.operation_id
  WHERE auth.uid() IS NOT NULL AND operation.user_id = auth.uid()
  ORDER BY operation.created_at DESC, operation.operation_id
  LIMIT 100;
$$;
REVOKE ALL ON FUNCTION public.atlas_my_operations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_my_operations() TO authenticated;

CREATE FUNCTION public.atlas_my_operation(_operation_id text)
RETURNS TABLE(operation_id text, kind text, created_at timestamptz, accounting_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT operation.operation_id, operation.kind, operation.created_at,
    COALESCE(request.status, 'pending')::text
  FROM public.atlas_operations AS operation
  LEFT JOIN public.atlas_usage_requests AS request
    ON request.user_id = operation.user_id AND request.request_id = operation.operation_id
  WHERE auth.uid() IS NOT NULL AND operation.user_id = auth.uid() AND operation.operation_id = _operation_id;
$$;
REVOKE ALL ON FUNCTION public.atlas_my_operation(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atlas_my_operation(text) TO authenticated;
