BEGIN;
SELECT plan(16);

INSERT INTO auth.users
(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
 raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
('ae000000-0000-4000-8000-000000000001',
 '00000000-0000-0000-0000-000000000000',
 'authenticated','authenticated','journal-owner@example.test',
 '',now(),'{}','{}',now(),now()),
('ae000000-0000-4000-8000-000000000002',
 '00000000-0000-0000-0000-000000000000',
 'authenticated','authenticated','journal-founder@example.test',
 '',now(),'{}','{}',now(),now()),
('ae000000-0000-4000-8000-000000000003',
 '00000000-0000-0000-0000-000000000000',
 'authenticated','authenticated','journal-ineligible@example.test',
 '',now(),'{}','{}',now(),now());

INSERT INTO public.founder_atlas_entitlements(user_id)
VALUES ('ae000000-0000-4000-8000-000000000002');

INSERT INTO public.atlas_founder_operators(user_id)
VALUES ('ae000000-0000-4000-8000-000000000002');

SELECT ok(
  (SELECT relrowsecurity FROM pg_class
    WHERE oid='public.learner_journals'::regclass),
  'Journal RLS is enabled'
);

SELECT ok(
  NOT has_table_privilege('anon','public.learner_journals','SELECT'),
  'Anonymous users cannot read journals'
);

SELECT set_config('request.jwt.claim.sub',
 'ae000000-0000-4000-8000-000000000001',true);

SET LOCAL ROLE authenticated;

SELECT is(
  public.declare_age_eligibility('1980-01-01')->>'status',
  'adult','Owner is eligible'
);

SELECT lives_ok(
  $$INSERT INTO public.learner_journals(user_id)
  VALUES(auth.uid())$$,
  'Owner can create journal'
);

SELECT is(
  (SELECT count(*) FROM public.learner_journals),
  1::bigint,'Owner can read journal'
);

SELECT lives_ok(
  $$UPDATE public.learner_journals
  SET weekly_goal=3,revision=1
  WHERE user_id=auth.uid() AND revision=0$$,
  'Owner can update journal'
);

SELECT is(
  (SELECT weekly_goal FROM public.learner_journals),
  3,'Goal persists'
);

WITH changed AS (
    UPDATE public.learner_journals SET revision=2
    WHERE user_id=auth.uid() AND revision=0 RETURNING user_id
  )
SELECT is((SELECT count(*) FROM changed),
  0::bigint,'Stale revision cannot overwrite current data'
);

SELECT throws_ok(
  $$UPDATE public.learner_journals SET weekly_goal=8$$,
  '23514',NULL,'Invalid goal is rejected'
);

SELECT throws_ok(
  $$UPDATE public.learner_journals SET entries=
    jsonb_build_array(repeat('x',2097153))$$,
  '23514',NULL,'Storage limit is enforced'
);

RESET ROLE;

SELECT set_config('request.jwt.claim.sub',
 'ae000000-0000-4000-8000-000000000002',true);

SET LOCAL ROLE authenticated;

SELECT is(
  public.declare_age_eligibility('1980-01-01')->>'status',
  'adult','Founder test account is eligible'
);

SELECT is(
  (SELECT count(*) FROM public.learner_journals),
  0::bigint,'Founder cannot read another journal'
);

WITH changed AS (
    UPDATE public.learner_journals SET weekly_goal=7 RETURNING user_id
  )
SELECT is((SELECT count(*) FROM changed),
  0::bigint,'Founder cannot edit another journal'
);

SELECT throws_ok(
  $$INSERT INTO public.learner_journals(user_id)
    VALUES('ae000000-0000-4000-8000-000000000001')$$,
  '42501',NULL,'Cannot impersonate journal owner'
);

RESET ROLE;

SELECT set_config('request.jwt.claim.sub',
 'ae000000-0000-4000-8000-000000000003',true);

SET LOCAL ROLE authenticated;

SELECT throws_ok(
  $$INSERT INTO public.learner_journals(user_id)
  VALUES(auth.uid())$$,
  '42501',NULL,'Ineligible account cannot create journal'
);

RESET ROLE;

SELECT set_config('request.jwt.claim.sub',
 'ae000000-0000-4000-8000-000000000001',true);

SET LOCAL ROLE authenticated;

WITH deleted AS (
    DELETE FROM public.learner_journals
    WHERE user_id=auth.uid() RETURNING user_id
  )
SELECT is((SELECT count(*) FROM deleted),
  1::bigint,'Owner can permanently delete journal'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
