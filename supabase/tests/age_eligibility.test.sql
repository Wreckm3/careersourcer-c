BEGIN;
SELECT plan(27);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
 ('a1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','age1@example.test','',now(),'{}','{}',now(),now()),
 ('a1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','age2@example.test','',now(),'{}','{}',now(),now()),
 ('a1000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','age3@example.test','',now(),'{}','{}',now(),now()),
 ('a1000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','age4@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES ('a1000000-0000-4000-8000-000000000004');
INSERT INTO public.atlas_founder_operators(user_id) VALUES ('a1000000-0000-4000-8000-000000000004');

SELECT ok(public.validate_age_declaration('2000-02-29'), 'valid leap date is accepted');
SELECT ok(NOT public.validate_age_declaration('2001-02-29'), 'invalid leap date rejected');
SELECT ok(NOT public.validate_age_declaration('not-a-date'), 'malformed date rejected');
SELECT ok(NOT public.validate_age_declaration('0000-01-01'), 'year zero rejected');
SELECT ok(NOT public.validate_age_declaration(to_char((now() AT TIME ZONE 'UTC')::date + 1, 'YYYY-MM-DD')), 'future date rejected');
SELECT ok(NOT public.validate_age_declaration(NULL), 'missing date rejected');
SELECT is(eligibility_private.adult_eligibility_date('2008-02-29'::date),'2026-03-01'::date,'leap-day birthday becomes adult on March 1');
SELECT is(eligibility_private.adult_eligibility_date('2008-03-01'::date),'2026-03-01'::date,'ordinary birthday uses the same calendar date');
SELECT ok(NOT has_function_privilege('authenticated','eligibility_private.age_status_for(uuid)','EXECUTE') AND NOT has_function_privilege('anon','public.declare_age_eligibility(text)','EXECUTE'),'private arbitrary-user lookup and anonymous declarations are unavailable');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is(public.get_age_eligibility()->>'status','unknown','existing account has unknown age');
SELECT throws_ok($$SELECT public.declare_age_eligibility('2024-02-30')$$,'22023','INVALID_DATE_OF_BIRTH','invalid declaration is refused');
SELECT is(public.declare_age_eligibility(to_char(((now() AT TIME ZONE 'UTC')::date - interval '17 years')::date,'YYYY-MM-DD'))->>'status','underage','seventeen-year-old is underage');
SELECT throws_ok($$SELECT public.declare_age_eligibility('1980-01-01')$$,'23505','AGE_ALREADY_DECLARED','self-overwrite cannot elevate age');
SELECT throws_ok($$SELECT public.reset_age_declaration('a1000000-0000-4000-8000-000000000001')$$,'42501','AGE_CORRECTION_NOT_AUTHORIZED','ordinary user cannot reset own declaration');
RESET ROLE;
SELECT ok(NOT has_table_privilege('authenticated','eligibility_private.age_declarations','UPDATE') AND NOT has_table_privilege('authenticated','eligibility_private.age_declarations','INSERT') AND NOT has_table_privilege('authenticated','eligibility_private.age_declarations','DELETE'),'clients have no direct write privileges');
SELECT ok(NOT has_function_privilege('service_role','public.atlas_reserve_authorized_metered_request_unchecked_age(uuid,text,text,integer,integer,public.subscription_tier)','EXECUTE'),'service role cannot bypass age wrapper');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is(public.declare_age_eligibility(to_char(((now() AT TIME ZONE 'UTC')::date - interval '18 years')::date,'YYYY-MM-DD'))->>'status','adult','eighteenth birthday is adult');
RESET ROLE;
INSERT INTO eligibility_private.age_declarations(user_id,status,adult_eligible_on) VALUES
 ('a1000000-0000-4000-8000-000000000003','underage',(now() AT TIME ZONE 'UTC')::date);
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
SELECT is(public.get_age_eligibility()->>'status','adult','record promotes on eighteenth birthday');
RESET ROLE;
SELECT is((SELECT adult_eligible_on FROM eligibility_private.age_declarations WHERE user_id='a1000000-0000-4000-8000-000000000003'),NULL::date,'transition date removed after promotion');
SET LOCAL ROLE service_role;
SELECT is(public.atlas_reserve_authorized_metered_request('a1000000-0000-4000-8000-000000000001','age-test','openai/gpt-oss-120b',1,100,'free')->>'reason','age_eligibility_required','underage direct Groq reservation denied');
SELECT is(public.atlas_reserve_authorized_metered_request('a1000000-0000-4000-8000-000000000004','age-test','openai/gpt-oss-120b',1,100,'free')->>'reason','age_eligibility_required','founder with unknown age cannot bypass restriction');
SELECT isnt(public.atlas_reserve_authorized_metered_request('a1000000-0000-4000-8000-000000000002','age-test','openai/gpt-oss-120b',1,100,'free')->>'reason','age_eligibility_required','adult passes age guard and remains subject to other checks');
SELECT isnt(public.atlas_reserve_authorized_metered_request('a1000000-0000-4000-8000-000000000001','openai-test','gpt-6-luna',1,100,'free')->>'reason','age_eligibility_required','other providers retain their existing policy');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000004',true);
SET LOCAL ROLE authenticated;
SELECT lives_ok($$SELECT public.reset_age_declaration('a1000000-0000-4000-8000-000000000001')$$,'operator may reset an incorrect declaration');
RESET ROLE;
SELECT is((SELECT count(*) FROM eligibility_private.age_correction_events WHERE user_id='a1000000-0000-4000-8000-000000000001' AND operator_id='a1000000-0000-4000-8000-000000000004'),1::bigint,'reset is audited');
SELECT set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is(public.get_age_eligibility()->>'status','unknown','reset restores unknown until redeclaration');
SELECT is(public.declare_age_eligibility('1980-01-01')->>'status','adult','account holder can redeclare after controlled reset');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
