create schema if not exists founder_analytics_private;
revoke all on schema founder_analytics_private from public, anon, authenticated;
grant usage on schema founder_analytics_private to authenticated;
create table if not exists founder_analytics_private.access_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid not null,
  accessed_at timestamptz not null default now()
);
alter table founder_analytics_private.access_log enable row level security;
revoke all on founder_analytics_private.access_log from public, anon, authenticated;
create or replace function founder_analytics_private.allowed()
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from public.atlas_founder_operators where user_id=auth.uid())
    and exists (select 1 from public.founder_atlas_entitlements where user_id=auth.uid());
$$;
revoke all on function founder_analytics_private.allowed() from public, anon, authenticated;
grant execute on function founder_analytics_private.allowed() to authenticated;
create or replace function public.founder_analytics_allowed()
returns boolean language sql stable security invoker set search_path = ''
as $$ select founder_analytics_private.allowed(); $$;
revoke all on function public.founder_analytics_allowed() from public, anon, authenticated;
grant execute on function public.founder_analytics_allowed() to authenticated;
create or replace function founder_analytics_private.snapshot(_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare result jsonb; page_offset integer := greatest(0,least(coalesce(_offset,0),100000));
begin
  if not founder_analytics_private.allowed() then
    raise exception using errcode='42501',message='FOUNDER_REQUIRED';
  end if;
  insert into founder_analytics_private.access_log(actor_user_id) values(auth.uid());
  with accounts as (
    select u.id,u.created_at,coalesce(nullif(c.username,''),'Learner '||left(u.id::text,8)) as learner,
      p.selected_path,
      case when jsonb_typeof(p.completed_sessions)='array' then jsonb_array_length(p.completed_sessions) else 0 end as sessions,
      coalesce(p.streak_current,0) as streak,
      p.updated_at as progress_updated,
      b.expires_at as trial_expires_at,
      coalesce(b.revoked_at is null and b.expires_at>now(),false) as beta_active,
      coalesce(s.tier::text,'free') as tier,
      coalesce(s.tier::text<>'free' and s.status::text='active' and s.current_period_end>now(),false) as paid_active
    from auth.users u
    left join public.user_progress p on p.user_id=u.id
    left join public.collaboration_usernames c on c.user_id=u.id
    left join public.atlas_beta_access b on b.user_id=u.id
    left join public.subscriptions s on s.user_id=u.id
    where not coalesce(u.is_anonymous,false)
    and not exists(select 1 from public.atlas_founder_operators o where o.user_id=u.id)
    and not exists(select 1 from public.founder_atlas_entitlements f where f.user_id=u.id)
  ), usage as (
    select r.user_id,count(*) filter(where r.status='settled') as atlas_requests,
      max(r.created_at) filter(where r.status='settled') as atlas_last,
      count(*) filter(where r.status='settled' and r.created_at>=now()-interval '7 days') as atlas_7d
    from public.atlas_usage_requests r join accounts a on a.id=r.user_id group by r.user_id
  ), assessment as (
    select r.user_id,count(*) as assessments from public.atlas_studyflow_assessments r join accounts a on a.id=r.user_id group by r.user_id
  ), learners as (
    select a.*,coalesce(u.atlas_requests,0) as atlas_requests,coalesce(u.atlas_7d,0) as atlas_7d,
      coalesce(v.assessments,0) as assessments,
      greatest(a.progress_updated,u.atlas_last) as last_learning_signal
    from accounts a left join usage u on u.user_id=a.id left join assessment v on v.user_id=a.id
  )
  select jsonb_build_object(
    'captured_at',now(),
    'registered_learners',(select count(*) from learners),
    'new_learners_7d',(select count(*) from learners where created_at>=now()-interval '7 days'),
    'learning_signal_7d',(select count(*) from learners where last_learning_signal>=now()-interval '7 days'),
    'atlas_learners_7d',(select count(*) from learners where atlas_7d>0),
    'completed_sessions',(select coalesce(sum(sessions),0) from learners),
    'learners_with_completion',(select count(*) from learners where sessions>0),
    'active_beta',(select count(*) from learners where beta_active),
    'active_paid',(select count(*) from learners where paid_active),
    'beta_with_active_paid',(select count(*) from learners where trial_expires_at is not null and paid_active),
    'teams',(select count(*) from public.teams),
    'projects',(select count(*) from public.team_projects),
    'paths',coalesce((select jsonb_agg(jsonb_build_object('path',path,'learners',n) order by n desc,path) from (select coalesce(selected_path,'Not selected') as path,count(*) n from learners group by 1) p),'[]'::jsonb),
    'learners',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id) from (select id,learner,created_at,selected_path,sessions,streak,atlas_requests,assessments,last_learning_signal,beta_active,trial_expires_at,tier,paid_active from learners order by created_at desc,id limit 50 offset page_offset) q),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function founder_analytics_private.snapshot(integer) from public, anon, authenticated;
grant execute on function founder_analytics_private.snapshot(integer) to authenticated;
create or replace function public.founder_analytics_snapshot(_offset integer default 0)
returns jsonb language sql security invoker set search_path = ''
as $$ select founder_analytics_private.snapshot(_offset); $$;
revoke all on function public.founder_analytics_snapshot(integer) from public, anon, authenticated;
grant execute on function public.founder_analytics_snapshot(integer) to authenticated;
