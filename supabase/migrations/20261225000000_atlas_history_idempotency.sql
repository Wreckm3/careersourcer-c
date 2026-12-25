-- Additive hardening for history records created by the first Atlas migration.
ALTER TABLE public.atlas_conversation_messages
  ADD COLUMN payload_fingerprint text;

UPDATE public.atlas_conversation_messages
SET payload_fingerprint = encode(digest(jsonb_build_array(role, content)::text, 'sha256'), 'hex')
WHERE payload_fingerprint IS NULL;

CREATE FUNCTION public.set_atlas_message_payload_fingerprint()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.payload_fingerprint := encode(digest(jsonb_build_array(NEW.role, NEW.content)::text, 'sha256'), 'hex');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_atlas_message_payload_fingerprint() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER atlas_messages_set_payload_fingerprint
  BEFORE INSERT OR UPDATE OF role, content ON public.atlas_conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_atlas_message_payload_fingerprint();

ALTER TABLE public.atlas_conversation_messages
  ALTER COLUMN payload_fingerprint SET NOT NULL,
  ADD CONSTRAINT atlas_conversation_messages_payload_fingerprint_check
    CHECK (payload_fingerprint = encode(digest(jsonb_build_array(role, content)::text, 'sha256'), 'hex'));

CREATE OR REPLACE FUNCTION public.append_atlas_conversation_message(
  _conversation_id uuid, _role text, _content text, _idempotency_key text
) RETURNS public.atlas_conversation_messages
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_fingerprint text := encode(digest(jsonb_build_array(_role, _content)::text, 'sha256'), 'hex');
  v_message public.atlas_conversation_messages;
BEGIN
  IF v_user_id IS NULL OR _role NOT IN ('user', 'assistant')
    OR char_length(_content) > 200000 OR char_length(_idempotency_key) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_ATLAS_CONVERSATION_MESSAGE';
  END IF;
  SELECT * INTO v_message FROM public.atlas_conversation_messages
    WHERE conversation_id = _conversation_id AND idempotency_key = _idempotency_key;
  IF FOUND THEN
    IF v_message.user_id <> v_user_id THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'ATLAS_CONVERSATION_FORBIDDEN'; END IF;
    IF v_message.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ATLAS_IDEMPOTENCY_PAYLOAD_CONFLICT';
    END IF;
    RETURN v_message;
  END IF;
  INSERT INTO public.atlas_conversation_messages(conversation_id,user_id,role,content,idempotency_key,payload_fingerprint)
  VALUES (_conversation_id,v_user_id,_role,_content,_idempotency_key,v_fingerprint)
  RETURNING * INTO v_message;
  RETURN v_message;
EXCEPTION WHEN unique_violation THEN
  SELECT * INTO v_message FROM public.atlas_conversation_messages
    WHERE conversation_id = _conversation_id AND idempotency_key = _idempotency_key;
  IF v_message.user_id = v_user_id AND v_message.payload_fingerprint = v_fingerprint THEN RETURN v_message; END IF;
  RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ATLAS_IDEMPOTENCY_PAYLOAD_CONFLICT';
END;
$$;
REVOKE ALL ON FUNCTION public.append_atlas_conversation_message(uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.append_atlas_conversation_message(uuid,text,text,text) TO authenticated;
