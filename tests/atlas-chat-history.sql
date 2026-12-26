-- Run in a disposable migrated database.
begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  chat uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  request uuid := gen_random_uuid();
begin
  insert into auth.users(id) values (a), (b);
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;
  perform public.atlas_save_turn(a, chat, request, 'Career paths', null);
  perform public.atlas_save_turn(a, other, gen_random_uuid(), 'Second chat', 'Reply');
  perform public.atlas_save_turn(a, chat, request, 'Career paths', 'Research');
  perform public.atlas_save_turn(a, chat, request, 'Career paths', null);
  perform public.atlas_save_turn(a, chat, gen_random_uuid(), 'Continue on phone', 'Next step');
  assert (select chat_id = chat and title = 'Career paths' and turn_count = 2
    from public.atlas_list_chats(a) limit 1);
  assert (select array_agg(answer order by position) from public.atlas_chat_turns
    where chat_id = chat) = array['Research','Next step'];
  assert (select count(*) from public.atlas_list_chats(a)) = 2;
  perform set_config('request.jwt.claim.sub', b::text, true);
  assert not exists(select from public.atlas_list_chats(a));
  assert not exists(select from public.atlas_chat_turns);
  begin
    perform public.atlas_save_turn(a, chat, request, 'Career paths', 'Overwrite');
    raise exception 'Wrong owner';
  exception when insufficient_privilege then null;
  end;
  reset role;
  delete from public.atlas_memories where user_id = a;
  assert not exists(select from public.atlas_chat_turns where user_id = a);
end;
$$;
rollback;
