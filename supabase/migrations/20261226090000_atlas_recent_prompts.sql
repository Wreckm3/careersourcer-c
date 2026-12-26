-- Sidebar history belongs to the account, independently of paid model memory.
-- Keep it on the same row so existing memory deletion also removes prompts.
alter table public.atlas_memories
  add column if not exists recent_prompts text[] not null default '{}';

-- A null prompt reads history. A submission moves it to the front atomically,
-- without replacing a second device's prompts or writing any project fields.
create or replace function public.atlas_recent_prompts(_user_id uuid, _prompt text default null)
returns text[]
language plpgsql security invoker
set search_path = ''
as $$
declare
  prompts text[];
begin
  if auth.uid() is null or auth.uid() is distinct from _user_id then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;

  if _prompt is null then
    select recent_prompts into prompts from public.atlas_memories where user_id = _user_id;
    return coalesce(prompts, '{}'::text[]);
  end if;

  _prompt := btrim(_prompt);
  if char_length(_prompt) not between 1 and 2000 then
    raise exception 'Invalid prompt length' using errcode = '22023';
  end if;

  insert into public.atlas_memories as m (user_id, recent_prompts)
  values (_user_id, array[_prompt])
  on conflict (user_id) do update
    set recent_prompts = (array_prepend(_prompt, array_remove(m.recent_prompts, _prompt)))[1:50]
  returning recent_prompts into prompts;
  return prompts;
end;
$$;

revoke all on function public.atlas_recent_prompts(uuid, text) from public, anon;
grant execute on function public.atlas_recent_prompts(uuid, text) to authenticated;
