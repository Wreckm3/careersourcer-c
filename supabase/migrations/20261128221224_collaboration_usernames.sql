-- Only public-facing handles; private profiles remain private.
create table public.collaboration_usernames (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  constraint collaboration_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint collaboration_username_reserved check (username not in
    ('atlas','admin','administrator','support','careersourcer','moderator','system','official','staff'))
);
alter table public.collaboration_usernames enable row level security;
revoke all on public.collaboration_usernames from public, anon, authenticated;
grant select, insert, update on public.collaboration_usernames to authenticated;
create policy usernames_read_self_or_teammate on public.collaboration_usernames
  for select to authenticated using (
    user_id = (select auth.uid()) or exists (
      select 1 from public.team_members m
      where m.user_id = collaboration_usernames.user_id and m.status = 'active'
      and public.is_active_team_member(m.team_id)
    )
  );
create policy usernames_insert_self on public.collaboration_usernames
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy usernames_update_self on public.collaboration_usernames
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
