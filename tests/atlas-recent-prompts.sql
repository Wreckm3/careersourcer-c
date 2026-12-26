-- Run on a disposable, migrated database as postgres.
begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  history text[];
begin
  insert into auth.users (id) values (a), (b);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  assert public.atlas_recent_prompts(a) = '{}'::text[];
  perform public.atlas_recent_prompts(a, 'laptop');
  perform public.atlas_recent_prompts(a, 'phone');
  assert public.atlas_recent_prompts(a) = array['phone', 'laptop'];
  assert public.atlas_recent_prompts(a, ' laptop ') = array['laptop', 'phone'];

  -- A project memory save must not replace a second device's history.
  insert into public.atlas_memories (user_id, learning_path) values (a, 'design')
    on conflict (user_id) do update set learning_path = excluded.learning_path;
  assert public.atlas_recent_prompts(a) = array['laptop', 'phone'];
  for i in 1..55 loop
    perform public.atlas_recent_prompts(a, 'topic ' || i);
  end loop;
  history := public.atlas_recent_prompts(a);
  assert cardinality(history) = 50 and history[1] = 'topic 55' and history[50] = 'topic 6';
  assert (select learning_path from public.atlas_memories where user_id = a) = 'design';

  perform set_config('request.jwt.claim.sub', b::text, true);
  assert public.atlas_recent_prompts(b) = '{}'::text[];
  begin
    perform public.atlas_recent_prompts(a, 'wrong account');
    raise exception 'Cross-account save allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.atlas_recent_prompts(a);
    raise exception 'Cross-account read allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
