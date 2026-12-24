CREATE TABLE public.atlas_conversations (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  legacy_source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT atlas_conversations_id_user_unique UNIQUE (id, user_id),
  CONSTRAINT atlas_conversations_legacy_source_unique UNIQUE (user_id, legacy_source)
);

CREATE INDEX atlas_conversations_user_updated_idx
  ON public.atlas_conversations (user_id, updated_at DESC, id DESC);

CREATE TABLE public.atlas_conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) <= 200000),
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 1 AND 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT atlas_conversation_messages_owner_fk
    FOREIGN KEY (conversation_id, user_id)
    REFERENCES public.atlas_conversations (id, user_id) ON DELETE CASCADE,
  CONSTRAINT atlas_conversation_messages_idempotency_unique
    UNIQUE (conversation_id, idempotency_key)
);

CREATE INDEX atlas_conversation_messages_user_idx
  ON public.atlas_conversation_messages (user_id, conversation_id);
CREATE INDEX atlas_conversation_messages_order_idx
  ON public.atlas_conversation_messages (conversation_id, created_at, id);

ALTER TABLE public.atlas_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atlas_conversations REPLICA IDENTITY FULL;
ALTER TABLE public.atlas_conversation_messages REPLICA IDENTITY FULL;

REVOKE ALL ON public.atlas_conversations, public.atlas_conversation_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.atlas_conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.atlas_conversation_messages TO authenticated;
GRANT ALL ON public.atlas_conversations, public.atlas_conversation_messages TO service_role;

CREATE POLICY "Users select own Atlas conversations"
  ON public.atlas_conversations FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users insert own Atlas conversations"
  ON public.atlas_conversations FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own Atlas conversations"
  ON public.atlas_conversations FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own Atlas conversations"
  ON public.atlas_conversations FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users select own Atlas conversation messages"
  ON public.atlas_conversation_messages FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users insert own Atlas conversation messages"
  ON public.atlas_conversation_messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.atlas_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "Users update own Atlas conversation messages"
  ON public.atlas_conversation_messages FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.atlas_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "Users delete own Atlas conversation messages"
  ON public.atlas_conversation_messages FOR DELETE TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.atlas_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

-- Serialize first-conversation creation with the one-time legacy import.
CREATE FUNCTION public.lock_atlas_conversation_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 47712026));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.lock_atlas_conversation_owner() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER atlas_conversations_lock_owner
  BEFORE INSERT ON public.atlas_conversations
  FOR EACH ROW EXECUTE FUNCTION public.lock_atlas_conversation_owner();

CREATE FUNCTION public.set_atlas_conversation_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_atlas_conversation_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER atlas_conversations_set_updated_at
  BEFORE UPDATE ON public.atlas_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_atlas_conversation_updated_at();

CREATE FUNCTION public.touch_atlas_conversation_after_message()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  UPDATE public.atlas_conversations
  SET updated_at = clock_timestamp()
  WHERE id = NEW.conversation_id AND user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_atlas_conversation_after_message() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER atlas_messages_touch_conversation
  AFTER INSERT ON public.atlas_conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.touch_atlas_conversation_after_message();

CREATE FUNCTION public.import_atlas_legacy_conversation(_user_id uuid, _messages jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_conversation_id uuid;
  v_message jsonb;
BEGIN
  IF v_user_id IS NULL OR _user_id IS DISTINCT FROM v_user_id
     OR jsonb_typeof(_messages) IS DISTINCT FROM 'array'
     OR COALESCE(jsonb_array_length(_messages), 0) NOT BETWEEN 1 AND 16 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_LEGACY_ATLAS_HISTORY';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_user_id::text, 47712026));

  SELECT id INTO v_conversation_id
  FROM public.atlas_conversations
  WHERE user_id = v_user_id AND legacy_source = 'atlas_memories_recent_conversations';
  IF FOUND THEN RETURN v_conversation_id; END IF;

  IF EXISTS (SELECT 1 FROM public.atlas_conversations WHERE user_id = v_user_id) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.atlas_conversations (id, user_id, title, legacy_source)
  VALUES (
    gen_random_uuid(),
    v_user_id,
    'Imported legacy Atlas history',
    'atlas_memories_recent_conversations'
  )
  RETURNING id INTO v_conversation_id;

  FOR v_message IN SELECT value FROM jsonb_array_elements(_messages)
  LOOP
    IF v_message->>'role' NOT IN ('user', 'assistant')
       OR v_message->>'content' IS NULL
       OR char_length(v_message->>'content') > 200000
       OR v_message->>'idempotency_key' IS NULL
       OR char_length(v_message->>'idempotency_key') NOT BETWEEN 1 AND 160 THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_LEGACY_ATLAS_MESSAGE';
    END IF;

    INSERT INTO public.atlas_conversation_messages
      (conversation_id, user_id, role, content, idempotency_key)
    VALUES (
      v_conversation_id,
      v_user_id,
      v_message->>'role',
      v_message->>'content',
      v_message->>'idempotency_key'
    )
    ON CONFLICT (conversation_id, idempotency_key) DO NOTHING;
  END LOOP;

  RETURN v_conversation_id;
END;
$$;
REVOKE ALL ON FUNCTION public.import_atlas_legacy_conversation(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_atlas_legacy_conversation(uuid, jsonb) TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'atlas_conversations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.atlas_conversations;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'atlas_conversation_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.atlas_conversation_messages;
  END IF;
END;
$$;
