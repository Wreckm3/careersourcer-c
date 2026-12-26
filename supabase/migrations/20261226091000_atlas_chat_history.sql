-- One row per request. Two devices can append without replacing each other's turns.
create table public.atlas_chat_turns (
  user_id uuid not null references public.atlas_memories(user_id) on delete cascade,
  chat_id uuid not null,
  request_id uuid not null,
  position bigint generated always as identity,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 2000),
  answer text check (char_length(answer) between 1 and 131072),
  primary key (user_id, request_id)
);
create index atlas_chat_order on public.atlas_chat_turns (user_id, chat_id, position);
alter table public.atlas_chat_turns enable row level security;
revoke all on public.atlas_chat_turns from public, anon, authenticated;
grant select, insert (user_id, chat_id, request_id, prompt, answer), update (answer)
  on public.atlas_chat_turns to authenticated;
create policy own_chat_turns on public.atlas_chat_turns for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.atlas_save_turn(_user_id uuid, _chat_id uuid, _request_id uuid, _prompt text, _answer text)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from _user_id then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;
  insert into public.atlas_memories(user_id) values (_user_id) on conflict do nothing;
  insert into public.atlas_chat_turns as t (user_id, chat_id, request_id, prompt, answer)
  values (_user_id, _chat_id, _request_id, _prompt, _answer)
  on conflict (user_id, request_id) do update
    set answer = coalesce(t.answer, excluded.answer)
    where t.chat_id = excluded.chat_id and t.prompt = excluded.prompt;
  if not found then raise exception 'Request already belongs to another turn'; end if;
end;
$$;

-- Only return headings for the sidebar. Read a transcript on explicit selection.
create function public.atlas_list_chats(_user_id uuid)
returns table(chat_id uuid, title text, turn_count bigint)
language sql stable security invoker set search_path = ''
as $$
  select grouped.chat_id, left(first_turn.prompt, 120), grouped.n
  from (
    select t.chat_id, min(t.position) as first_pos, max(t.position) as last_pos, count(*) as n
    from public.atlas_chat_turns t
    where t.user_id = _user_id and _user_id = auth.uid()
    group by t.chat_id
  ) grouped
  join public.atlas_chat_turns first_turn on first_turn.user_id = _user_id
    and first_turn.chat_id = grouped.chat_id and first_turn.position = grouped.first_pos
  order by grouped.last_pos desc;
$$;

revoke all on function public.atlas_save_turn(uuid,uuid,uuid,text,text) from public, anon;
revoke all on function public.atlas_list_chats(uuid) from public, anon;
grant execute on function public.atlas_save_turn(uuid,uuid,uuid,text,text) to authenticated;
grant execute on function public.atlas_list_chats(uuid) to authenticated;
