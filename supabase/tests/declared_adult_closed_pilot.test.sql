BEGIN;
SELECT plan(12);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES
 ('a3000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-dob-operator@example.test','',now(),'{}','{}',now(),now()),
 ('a3000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-dob-adult@example.test','',now(),'{}','{}',now(),now()),
 ('a3000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pilot-dob-teen@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.founder_atlas_entitlements(user_id) VALUES ('a3000000-0000-4000-8000-000000000001');
INSERT INTO public.atlas_founder_operators(user_id) VALUES ('a3000000-0000-4000-8000-000000000001');
INSERT INTO eligibility_private.age_declarations(user_id,status) VALUES ('a3000000-0000-4000-8000-000000000002','adult');
INSERT INTO eligibility_private.age_declarations(user_id,status,adult_eligible_on) VALUES ('a3000000-0000-4000-8000-000000000003','teen_13_17',(now() AT TIME ZONE 'UTC')::date + 365);
SELECT set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT is(public.atlas_beta_pilot_set_closed(true),true,'closed beta enabled in isolated test');
RESET ROLE;
SELECT ok(NOT eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000002'),'uninvited declaration does not qualify');
SET LOCAL ROLE authenticated;
SELECT public.atlas_beta_access_grant('a3000000-0000-4000-8000-000000000002',NULL);
SELECT public.atlas_beta_access_grant('a3000000-0000-4000-8000-000000000003',NULL);
RESET ROLE;
SELECT ok(eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000002'),'confirmed invited declared adult qualifies for alternative pilot path');
SELECT ok(NOT eligibility_private.groq_verified_adult_for('a3000000-0000-4000-8000-000000000002'),'declaration does not manufacture independent review');
SELECT ok(NOT eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000003'),'known teen denied even with invitation');
SELECT is(eligibility_private.groq_eligibility_status_for('a3000000-0000-4000-8000-000000000002'),'eligible','provider status agrees with closed beta policy');
UPDATE public.atlas_beta_pilot_settings SET closed_pilot=false WHERE setting_id='atlas';
SELECT ok(NOT eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000002'),'public/open pilot cannot use alternative path');
UPDATE public.atlas_beta_pilot_settings SET closed_pilot=true WHERE setting_id='atlas';
UPDATE auth.users SET email_confirmed_at=NULL WHERE id='a3000000-0000-4000-8000-000000000002';
SELECT ok(NOT eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000002'),'unconfirmed email denied');
UPDATE auth.users SET email_confirmed_at=now() WHERE id='a3000000-0000-4000-8000-000000000002';
INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
VALUES ('a3000000-0000-4000-8000-000000000002','adult_18_plus','denied',now(),now()+interval '1 day','pilot-test-denial');
SELECT ok(NOT eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000002'),'recorded denial cannot be overridden');
SELECT is(eligibility_private.groq_eligibility_status_for('a3000000-0000-4000-8000-000000000002'),'additional_verification_required','known conflict remains blocked');
DELETE FROM eligibility_private.account_reviews WHERE user_id='a3000000-0000-4000-8000-000000000002';
SELECT set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT public.atlas_beta_access_revoke('a3000000-0000-4000-8000-000000000002','synthetic test revocation');
RESET ROLE;
SELECT ok(NOT eligibility_private.groq_declared_pilot_adult_for('a3000000-0000-4000-8000-000000000002'),'revocation closes alternative path');
SELECT ok(NOT has_function_privilege('authenticated','eligibility_private.groq_declared_pilot_adult_for(uuid)','EXECUTE'),'client cannot query arbitrary account predicate');
SELECT * FROM finish();
ROLLBACK;