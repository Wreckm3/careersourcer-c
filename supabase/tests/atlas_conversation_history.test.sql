BEGIN;
SELECT plan(26);

INSERT INTO auth.users
  (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('af000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'history-owner@example.test', '', now(), '{}', '{}', now(), now()),
  ('af000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'history-other@example.test', '', now(), '{}', '{}', now(), now());

SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid='public.atlas_conversations'::regclass)
  AND (SELECT relrowsecurity FROM pg_class WHERE oid='public.atlas_conversation_messages'::regclass),
  'RLS is enabled on both transcript tables'
);
SELECT ok(
  has_table_privilege('authenticated', 'public.atlas_conversations', 'SELECT,INSERT,UPDATE,DELETE')
  AND has_table_privilege('authenticated', 'public.atlas_conversation_messages', 'SELECT,INSERT,UPDATE,DELETE'),
  'authenticated users have transcript DML privileges subject to RLS'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.atlas_conversations', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.atlas_conversation_messages', 'SELECT'),
  'anonymous users cannot read transcripts'
);
SELECT ok(
  (SELECT count(*) = 8 FROM pg_policies
   WHERE schemaname='public' AND tablename IN ('atlas_conversations','atlas_conversation_messages')),
  'all four operations have ownership policies on each table'
);

SELECT set_config('request.jwt.claim.sub', 'af000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$INSERT INTO public.atlas_conversations(id,user_id,title)
    VALUES('af000000-0000-4000-8000-000000000011',auth.uid(),'Owned history')$$,
  'a learner can create a conversation'
);
SELECT lives_ok(
  $$INSERT INTO public.atlas_conversation_messages(conversation_id,user_id,role,content,idempotency_key)
    VALUES('af000000-0000-4000-8000-000000000011',auth.uid(),'user','A saved prompt','prompt-1')$$,
  'a learner can append a message to their conversation'
);
SELECT is((SELECT count(*)::integer FROM public.atlas_conversations), 1, 'owner can list their conversation');
SELECT is((SELECT count(*)::integer FROM public.atlas_conversation_messages), 1, 'owner can load their message');
SELECT lives_ok(
  $$UPDATE public.atlas_conversations SET title='Updated history'
    WHERE id='af000000-0000-4000-8000-000000000011'$$,
  'owner can update their title'
);
SELECT is(
  (SELECT title FROM public.atlas_conversations WHERE id='af000000-0000-4000-8000-000000000011'),
  'Updated history',
  'conversation title update is persisted'
);
INSERT INTO public.atlas_conversation_messages(conversation_id,user_id,role,content,idempotency_key)
VALUES('af000000-0000-4000-8000-000000000011',auth.uid(),'user','A saved prompt','prompt-1')
ON CONFLICT (conversation_id,idempotency_key) DO NOTHING;
SELECT is((SELECT count(*)::integer FROM public.atlas_conversation_messages), 1, 'duplicate idempotency key does not duplicate a message');
SELECT throws_ok(
  $$SELECT public.append_atlas_conversation_message(
    'af000000-0000-4000-8000-000000000011', 'user', 'Different message', 'prompt-1'
  )$$,
  '22023', 'ATLAS_IDEMPOTENCY_PAYLOAD_CONFLICT', 'reused idempotency keys cannot silently discard different content'
);
SELECT throws_ok(
  $$UPDATE public.atlas_conversation_messages SET content='Mutated message'
    WHERE conversation_id='af000000-0000-4000-8000-000000000011' AND idempotency_key='prompt-1'$$,
  '22023', 'ATLAS_MESSAGE_IMMUTABLE', 'an idempotent message cannot be mutated after creation'
);
SELECT throws_ok(
  $$UPDATE public.atlas_conversation_messages SET created_at=clock_timestamp()
    WHERE conversation_id='af000000-0000-4000-8000-000000000011' AND idempotency_key='prompt-1'$$,
  '22023', 'ATLAS_MESSAGE_IMMUTABLE', 'message chronology cannot be mutated after creation'
);
SELECT throws_ok(
  $$INSERT INTO public.atlas_conversations(id,user_id,title)
    VALUES('af000000-0000-4000-8000-000000000012','af000000-0000-4000-8000-000000000002','Impersonated')$$,
  '42501', NULL, 'owner cannot create a conversation for another account'
);
SELECT throws_ok(
  $$UPDATE public.atlas_conversations SET user_id='af000000-0000-4000-8000-000000000002'
    WHERE id='af000000-0000-4000-8000-000000000011'$$,
  '42501', NULL, 'owner cannot transfer a conversation to another account'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', 'af000000-0000-4000-8000-000000000002', true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*)::integer FROM public.atlas_conversations), 0, 'another learner cannot list the first learner conversation');
SELECT is((SELECT count(*)::integer FROM public.atlas_conversation_messages), 0, 'another learner cannot read the first learner messages');
SELECT is(
  public.import_atlas_legacy_conversation(
    auth.uid(),
    '[{"role":"user","content":"Old prompt","idempotency_key":"legacy-recent-0"},{"role":"assistant","content":"Old reply","idempotency_key":"legacy-recent-1"}]'::jsonb
  ),
  public.import_atlas_legacy_conversation(
    auth.uid(),
    '[{"role":"user","content":"Old prompt","idempotency_key":"legacy-recent-0"},{"role":"assistant","content":"Old reply","idempotency_key":"legacy-recent-1"}]'::jsonb
  ),
  'legacy import returns the same conversation on repeat'
);
SELECT is((SELECT count(*)::integer FROM public.atlas_conversations), 1, 'legacy import creates only one conversation');
SELECT is((SELECT count(*)::integer FROM public.atlas_conversation_messages), 2, 'legacy import preserves the snapshot messages');
SELECT is(
  (SELECT title FROM public.atlas_conversations),
  'Imported legacy Atlas history',
  'legacy snapshot is labelled without invented conversation boundaries'
);
RESET ROLE;

SELECT ok(
  (SELECT count(*) = 2 FROM pg_publication_tables
   WHERE pubname='supabase_realtime' AND schemaname='public'
     AND tablename IN ('atlas_conversations','atlas_conversation_messages')),
  'both owned transcript tables are published for realtime'
);
SELECT throws_ok(
  $$INSERT INTO public.atlas_conversation_messages(conversation_id,user_id,role,content,idempotency_key)
    VALUES(
      'af000000-0000-4000-8000-000000000011',
      'af000000-0000-4000-8000-000000000002',
      'assistant','Cross-account','cross-1'
    )$$,
  '23503', NULL, 'composite foreign key prevents a different owner from referencing the conversation'
);

SELECT set_config('request.jwt.claim.sub', 'af000000-0000-4000-8000-000000000001', true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(
  $$DELETE FROM public.atlas_conversations
    WHERE id='af000000-0000-4000-8000-000000000011'$$,
  'owner can delete their conversation'
);
SELECT is(
  (SELECT count(*)::integer FROM public.atlas_conversation_messages
    WHERE conversation_id='af000000-0000-4000-8000-000000000011'),
  0,
  'deleting a conversation cascades to its transcript'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
