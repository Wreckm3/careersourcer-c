BEGIN;
SELECT plan(34);
INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
VALUES ('fe000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','reviewer@example.test','',now(),'{}','{}',now(),now()),
 ('fe000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','learner@example.test','',now(),'{}','{}',now(),now()),
 ('fe000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','other@example.test','',now(),'{}','{}',now(),now());
INSERT INTO atlas_review_private.reviewer_permissions(reviewer_id,branch_id,track_version,can_register,can_bind,can_review)
VALUES ('fe000000-0000-4000-8000-000000000001','business',1,true,true,true);
INSERT INTO atlas_review_private.reviewer_learners(reviewer_id,learner_id,branch_id,track_version)
VALUES ('fe000000-0000-4000-8000-000000000001','fe000000-0000-4000-8000-000000000002','business',1);
INSERT INTO public.atlas_studyflows(user_id,branch_id,status,revision,active_roadmap)
VALUES ('fe000000-0000-4000-8000-000000000002','business','active',1,'{"objectives":[{"stages":[{"lessons":[{"id":"pitch","completionCriteria":"Explain a customer problem"},{"id":"solution","completionCriteria":"Explain a solution"}]}]}]}');
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.atlas_register_curriculum_version('business',1,'[]','fixture') $$,'42501','Reviewer not authorized','unassigned reviewer cannot register');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT public.atlas_register_curriculum_version('business',1,'[{"moduleId":"a","criteria":[{"criterionId":"x","description":"Describe a customer problem"}],"prerequisites":["b"]},{"moduleId":"b","criteria":[{"criterionId":"y","description":"Describe customer needs"}],"prerequisites":["a"]}]','fixture') $$,'P0001','Curriculum cycle','cycle rejected atomically');
SELECT lives_ok($$ SELECT public.atlas_register_curriculum_version('business',1,'[{"moduleId":"pitching","criteria":[{"criterionId":"problem","description":"Explain a customer problem"}],"prerequisites":[]},{"moduleId":"solution","criteria":[{"criterionId":"solution-1","description":"Explain a practical solution"}],"prerequisites":["pitching"]}]','fixture') $$,'qualified reviewer registers version');
SELECT throws_ok($$ SELECT public.atlas_register_curriculum_version('business',1,'[{"moduleId":"x","criteria":[{"criterionId":"a","description":"Explain customer needs"}],"prerequisites":[]}]','fixture') $$,'P0001','Curriculum version exists','version immutable');
SELECT throws_ok($$ SELECT public.atlas_bind_curriculum_lesson('fe000000-0000-4000-8000-000000000003','business',1,'pitching',1,'pitch','fixture') $$,'42501','Reviewer not authorized','cross-user assignment denied');
SELECT lives_ok($$ SELECT public.atlas_bind_curriculum_lesson('fe000000-0000-4000-8000-000000000002','business',1,'pitching',1,'pitch','fixture') $$,'assigned reviewer binds exact lesson');
SELECT lives_ok($$ SELECT public.atlas_bind_curriculum_lesson('fe000000-0000-4000-8000-000000000002','business',1,'solution',1,'solution','fixture') $$,'reviewer binds dependent lesson');
RESET ROLE;
INSERT INTO public.atlas_studyflow_evidence(id,user_id,branch_id,roadmap_revision,item_id,evidence_text) VALUES
 ('fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000002','business',1,'pitch','Customers need affordable transport.'),
 ('fe000000-0000-4000-8000-000000000013','fe000000-0000-4000-8000-000000000002','business',1,'solution','Offer a shared shuttle.');
INSERT INTO public.atlas_studyflow_assessments(id,user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step) VALUES
 ('fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000002','business',1,'fe000000-0000-4000-8000-000000000011','criteria_met','Good','Continue'),
 ('fe000000-0000-4000-8000-000000000023','fe000000-0000-4000-8000-000000000002','business',1,'fe000000-0000-4000-8000-000000000013','criteria_met','Good','Continue');
SELECT set_config('test.binding_id',(SELECT id::text FROM public.atlas_curriculum_bindings WHERE user_id='fe000000-0000-4000-8000-000000000002' AND branch_id='business' AND module_id='pitching'),true);
SELECT set_config('test.solution_id',(SELECT id::text FROM public.atlas_curriculum_bindings WHERE user_id='fe000000-0000-4000-8000-000000000002' AND branch_id='business' AND module_id='solution'),true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.binding_id'),'fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000031','[]','fixture'),'P0001','Invalid criterion results','missing criterion rejected');
SELECT throws_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.binding_id'),'fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000031','[{"criterionId":"unknown","decision":"met","supportingEvidence":"Customers need affordable transport.","identifiedGaps":"","recommendedCorrectivePractice":""}]','fixture'),'P0001','Invalid criterion result','unknown criterion rejected');
SELECT throws_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.binding_id'),'fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000031','[{"criterionId":"problem","decision":"met","supportingEvidence":"fabricated","identifiedGaps":"","recommendedCorrectivePractice":""}]','fixture'),'P0001','Invalid criterion result','unverifiable supporting evidence rejected');
SELECT lives_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.binding_id'),'fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000031','[{"criterionId":"problem","decision":"met","supportingEvidence":"Customers need affordable transport.","identifiedGaps":"","recommendedCorrectivePractice":""}]','fixture'),'qualified review recorded');
SELECT lives_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.solution_id'),'fe000000-0000-4000-8000-000000000013','fe000000-0000-4000-8000-000000000023','fe000000-0000-4000-8000-000000000033','[{"criterionId":"solution-1","decision":"met","supportingEvidence":"Offer a shared shuttle.","identifiedGaps":"","recommendedCorrectivePractice":""}]','fixture'),'dependent lesson reviewed');
SELECT throws_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.binding_id'),'fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000031','[{"criterionId":"problem","decision":"met","supportingEvidence":"Customers need affordable transport.","identifiedGaps":"","recommendedCorrectivePractice":""}]','fixture'),'23505',NULL,'duplicate review is rejected');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='pitching'),true,'current reviewed evidence demonstrates mastery');
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='solution'),true,'reviewed prerequisite unlocks dependent module');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(format('SELECT public.atlas_revoke_curriculum_binding(%L)',current_setting('test.binding_id')),'assigned reviewer revokes mastered binding');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='pitching'),false,'revocation invalidates previously mastered binding');
RESET ROLE;
-- Administrator-only fixture reset to isolate later invalidation cases.
UPDATE public.atlas_curriculum_bindings SET revoked_at=NULL WHERE id=current_setting('test.binding_id')::uuid;
INSERT INTO public.atlas_studyflow_assessments(id,user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step,created_at) VALUES
 ('fe000000-0000-4000-8000-000000000024','fe000000-0000-4000-8000-000000000002','business',1,'fe000000-0000-4000-8000-000000000013','criteria_met','New assessment','Continue',now()-interval '1 day');
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='solution'),false,'new assessment invalidates review despite timestamp');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT lives_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.solution_id'),'fe000000-0000-4000-8000-000000000013','fe000000-0000-4000-8000-000000000024','fe000000-0000-4000-8000-000000000034','[{"criterionId":"solution-1","decision":"insufficient_evidence","supportingEvidence":"","identifiedGaps":"No cost analysis","recommendedCorrectivePractice":"Estimate operating costs"}]','fixture'),'insufficient evidence is recorded without mastery');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='solution'),false,'insufficient evidence never demonstrates mastery');
RESET ROLE;
UPDATE public.atlas_studyflows SET revision=2 WHERE user_id='fe000000-0000-4000-8000-000000000002' AND branch_id='business';
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='pitching'),false,'new roadmap revision invalidates review');
RESET ROLE;
UPDATE public.atlas_studyflows SET revision=1 WHERE user_id='fe000000-0000-4000-8000-000000000002' AND branch_id='business';
INSERT INTO public.atlas_studyflow_evidence(id,user_id,branch_id,roadmap_revision,item_id,evidence_text,created_at) VALUES
 ('fe000000-0000-4000-8000-000000000012','fe000000-0000-4000-8000-000000000002','business',1,'pitch','New evidence',now()-interval '1 day');
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='pitching'),false,'newer insertion invalidates review despite timestamp');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
SELECT throws_ok(format('SELECT public.atlas_review_curriculum_evidence(%L,%L,%L,%L,%L::jsonb,%L)',current_setting('test.binding_id'),'fe000000-0000-4000-8000-000000000011','fe000000-0000-4000-8000-000000000021','fe000000-0000-4000-8000-000000000032','[{"criterionId":"problem","decision":"met","supportingEvidence":"Customers need affordable transport.","identifiedGaps":"","recommendedCorrectivePractice":""}]','fixture'),'P0001','Stale review target','stale evidence rejected');
SELECT lives_ok(format('SELECT public.atlas_revoke_curriculum_binding(%L)',current_setting('test.binding_id')),'reviewer can revoke assigned binding');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','fe000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('business',1) WHERE module_id='pitching'),false,'revoked mapping cannot demonstrate mastery');
RESET ROLE;
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_curriculum_reviews','INSERT'),'learner cannot insert reviews');
SELECT ok(NOT has_table_privilege('service_role','public.atlas_curriculum_reviews','INSERT'),'service cannot bypass trusted writer');
SELECT ok(NOT has_table_privilege('authenticated','atlas_review_private.reviewer_permissions','INSERT'),'learner cannot assign reviewer');
SELECT ok(NOT has_table_privilege('authenticated','atlas_review_private.reviewer_learners','INSERT'),'learner cannot assign targets');
SELECT ok(NOT has_table_privilege('authenticated','atlas_review_private.review_attestations','INSERT'),'learner cannot forge provenance');
SELECT ok(NOT has_table_privilege('service_role','public.atlas_studyflow_evidence','UPDATE'),'service cannot alter submitted evidence');
SELECT ok(NOT has_table_privilege('service_role','public.atlas_studyflow_evidence','DELETE'),'service cannot delete evidence and revive an earlier review');
SELECT ok(NOT has_table_privilege('service_role','public.atlas_studyflow_assessments','UPDATE'),'service cannot alter a saved assessment');
SELECT ok(NOT has_table_privilege('service_role','public.atlas_studyflow_assessments','DELETE'),'service cannot delete an assessment and revive an earlier review');
SELECT * FROM finish();
ROLLBACK;
