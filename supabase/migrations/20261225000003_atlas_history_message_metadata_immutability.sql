-- The message table retains UPDATE for compatibility, but transcript ordering
-- and the idempotency fingerprint are part of an immutable persisted event.
CREATE OR REPLACE FUNCTION public.prevent_atlas_message_idempotency_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.role IS DISTINCT FROM OLD.role
    OR NEW.content IS DISTINCT FROM OLD.content
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
    OR NEW.payload_fingerprint IS DISTINCT FROM OLD.payload_fingerprint
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'ATLAS_MESSAGE_IMMUTABLE';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_atlas_message_idempotency_mutation() FROM PUBLIC, anon, authenticated;
