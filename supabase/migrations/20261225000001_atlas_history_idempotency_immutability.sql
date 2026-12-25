-- Keep the idempotency identity immutable even though authenticated users have
-- ordinary UPDATE privileges for their own transcript rows.
CREATE FUNCTION public.prevent_atlas_message_idempotency_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.role IS DISTINCT FROM OLD.role
    OR NEW.content IS DISTINCT FROM OLD.content
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ATLAS_MESSAGE_IMMUTABLE';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_atlas_message_idempotency_mutation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER atlas_messages_prevent_idempotency_mutation
  BEFORE UPDATE ON public.atlas_conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.prevent_atlas_message_idempotency_mutation();
