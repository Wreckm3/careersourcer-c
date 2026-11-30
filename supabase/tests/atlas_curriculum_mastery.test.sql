BEGIN;
-- Legacy service-inserted boolean reviews predate authenticated reviewer
-- provenance. They remain readable history but must never award mastery;
-- positive trusted-review coverage belongs in the Phase 22 regression suite.
SELECT plan(24);
INSERT INTO auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES ('de000000-0000-4000-8000-000000000071','00000000-0000-0000-0000-000000000000','authenticated','authenticated','curriculum-one@example.test','',now(),'{}','{}',now(),now()),
       ('de000000-0000-4000-8000-000000000072','00000000-0000-0000-0000-000000000000','authenticated','authenticated','curriculum-two@example.test','',now(),'{}','{}',now(),now());
INSERT INTO public.atlas_curriculum_modules(branch_id,track_version,module_id,rubric,prerequisites,review_ref) VALUES
 ('graphic-design',1,'layout','{"layout-1":"Explain visual hierarchy","layout-2":"Demonstrate contrast"}','{}','fixture-review'),
 ('graphic-design',1,'poster','{"poster-1":"Create a poster"}','{layout}','fixture-review'),
 ('graphic-design',1,'missing','{"missing-1":"Explain"}','{unregistered}','fixture-review'),
 ('graphic-design',1,'cycle-a','{"a-1":"Explain"}','{cycle-b}','fixture-review'),
 ('graphic-design',1,'cycle-b','{"b-1":"Explain"}','{cycle-a}','fixture-review'),
 ('graphic-design',2,'layout','{"layout-1":"Changed rubric"}','{}','fixture-review'),
 ('web-development',1,'layout','{"layout-1":"Write CSS"}','{}','fixture-review');
INSERT INTO public.atlas_studyflows(user_id,branch_id,status,revision,active_roadmap) VALUES
 ('de000000-0000-4000-8000-000000000071','graphic-design','active',1,'{"objectives":[{"stages":[{"lessons":[{"id":"personal-layout","completionCriteria":"Explain visual hierarchy and demonstrate contrast"},{"id":"personal-poster","completionCriteria":"Create a poster"}]}]}]}');
INSERT INTO public.atlas_studyflow_evidence(id,user_id,branch_id,roadmap_revision,item_id,evidence_text,created_at) VALUES
 ('de000000-0000-4000-8000-000000000081','de000000-0000-4000-8000-000000000071','graphic-design',1,'personal-layout','Practice evidence',now()-interval '1 day'),
 ('de000000-0000-4000-8000-000000000082','de000000-0000-4000-8000-000000000071','graphic-design',1,'personal-poster','Poster evidence',now()-interval '1 day');
INSERT INTO public.atlas_studyflow_assessments(id,user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step,created_at) VALUES
 ('de000000-0000-4000-8000-000000000091','de000000-0000-4000-8000-000000000071','graphic-design',1,'de000000-0000-4000-8000-000000000081','criteria_met','Good','Continue',now()-interval '1 day'),
 ('de000000-0000-4000-8000-000000000092','de000000-0000-4000-8000-000000000071','graphic-design',1,'de000000-0000-4000-8000-000000000082','criteria_met','Good','Continue',now()-interval '1 day');
SELECT ok(NOT has_function_privilege('anon','public.atlas_curriculum_mastery_snapshot(text,integer)','EXECUTE'),'anonymous snapshot denied');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_curriculum_modules','INSERT'),'learner cannot register rubrics');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_curriculum_bindings','INSERT'),'learner cannot forge mapping');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_curriculum_reviews','INSERT'),'learner cannot forge review');
SELECT ok(NOT has_table_privilege('authenticated','public.atlas_curriculum_reviews','UPDATE'),'learner cannot modify review');
SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000071',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'ordinary assessment is not curriculum mastery');
RESET ROLE;
INSERT INTO public.atlas_curriculum_bindings(id,user_id,branch_id,track_version,module_id,roadmap_revision,lesson_id,lesson_snapshot,rubric_snapshot,review_ref) VALUES
 ('de000000-0000-4000-8000-000000000101','de000000-0000-4000-8000-000000000071','graphic-design',1,'layout',1,'personal-layout','{"id":"personal-layout","completionCriteria":"Explain visual hierarchy and demonstrate contrast"}','{"layout-1":"Explain visual hierarchy","layout-2":"Demonstrate contrast"}','fixture-mapping'),
 ('de000000-0000-4000-8000-000000000102','de000000-0000-4000-8000-000000000071','graphic-design',1,'poster',1,'personal-poster','{"id":"personal-poster","completionCriteria":"Create a poster"}','{"poster-1":"Create a poster"}','fixture-mapping');
INSERT INTO public.atlas_curriculum_reviews(user_id,binding_id,evidence_id,assessment_id,rubric_snapshot,criterion_results,review_ref) VALUES
 ('de000000-0000-4000-8000-000000000071','de000000-0000-4000-8000-000000000101','de000000-0000-4000-8000-000000000081','de000000-0000-4000-8000-000000000091','{"layout-1":"Explain visual hierarchy","layout-2":"Demonstrate contrast"}','{"layout-1":true}','fixture-review'),
 ('de000000-0000-4000-8000-000000000071','de000000-0000-4000-8000-000000000102','de000000-0000-4000-8000-000000000082','de000000-0000-4000-8000-000000000092','{"poster-1":"Create a poster"}','{"poster-1":true}','fixture-review');
SET LOCAL ROLE authenticated;
SELECT is((SELECT demonstrated FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'partial criterion review fails closed');
SELECT is((SELECT demonstrated FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='poster'),false,'complete legacy boolean review is not trusted');
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='poster'),false,'untrusted review cannot bypass prerequisite');
SELECT is((SELECT prerequisites_met FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='missing'),false,'unknown prerequisite fails closed');
SELECT is((SELECT prerequisites_met FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='cycle-a'),false,'cyclic prerequisite fails closed');
RESET ROLE;
INSERT INTO public.atlas_curriculum_reviews(user_id,binding_id,evidence_id,assessment_id,rubric_snapshot,criterion_results,review_ref) VALUES
 ('de000000-0000-4000-8000-000000000071','de000000-0000-4000-8000-000000000101','de000000-0000-4000-8000-000000000081','de000000-0000-4000-8000-000000000091','{"layout-1":"Explain visual hierarchy","layout-2":"Demonstrate contrast"}','{"layout-1":true,"layout-2":true}','fixture-review-2');
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'complete legacy review cannot establish current mastery');
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='poster'),false,'legacy reviews cannot unlock progression');
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',2) WHERE module_id='layout'),false,'new curriculum version cannot inherit review');
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('web-development',1) WHERE module_id='layout'),false,'same module id in another branch cannot inherit review');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000072',true);
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM public.atlas_curriculum_reviews),0::bigint,'other learner cannot read reviews');
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'other learner cannot inherit mastery');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','de000000-0000-4000-8000-000000000071',true);
-- Latest review cannot silently switch the criterion meaning, even with all true results.
INSERT INTO public.atlas_curriculum_reviews(user_id,binding_id,evidence_id,assessment_id,rubric_snapshot,criterion_results,review_ref) VALUES
 ('de000000-0000-4000-8000-000000000071','de000000-0000-4000-8000-000000000101','de000000-0000-4000-8000-000000000081','de000000-0000-4000-8000-000000000091','{"layout-1":"Changed meaning","layout-2":"Demonstrate contrast"}','{"layout-1":true,"layout-2":true}','mismatched-review');
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'changed criterion meaning cannot promote a legacy review');
RESET ROLE;
INSERT INTO public.atlas_curriculum_reviews(user_id,binding_id,evidence_id,assessment_id,rubric_snapshot,criterion_results,review_ref) VALUES
 ('de000000-0000-4000-8000-000000000071','de000000-0000-4000-8000-000000000101','de000000-0000-4000-8000-000000000081','de000000-0000-4000-8000-000000000091','{"layout-1":"Explain visual hierarchy","layout-2":"Demonstrate contrast"}','{"layout-1":true,"layout-2":true}','restored-review');
UPDATE public.atlas_curriculum_bindings SET revoked_at=now() WHERE module_id='poster';
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='poster'),false,'revocation does not promote a legacy review');
RESET ROLE;
-- Restore fixture as database administrator to isolate subsequent regression cases.
UPDATE public.atlas_curriculum_bindings SET revoked_at=NULL WHERE module_id='poster';
UPDATE public.atlas_studyflows SET active_roadmap=jsonb_set(active_roadmap,'{objectives,0,stages,0,lessons,0,completionCriteria}','"Changed requirement"') WHERE user_id='de000000-0000-4000-8000-000000000071' AND branch_id='graphic-design';
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'changed lesson does not promote a legacy review');
RESET ROLE;
UPDATE public.atlas_studyflows SET active_roadmap=jsonb_set(active_roadmap,'{objectives,0,stages,0,lessons,0,completionCriteria}','"Explain visual hierarchy and demonstrate contrast"') WHERE user_id='de000000-0000-4000-8000-000000000071' AND branch_id='graphic-design';
INSERT INTO public.atlas_studyflow_assessments(id,user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step,created_at) VALUES
 ('de000000-0000-4000-8000-000000000093','de000000-0000-4000-8000-000000000071','graphic-design',1,'de000000-0000-4000-8000-000000000081','criteria_met','New assessment','Continue',now());
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'new assessment does not promote a legacy review');
RESET ROLE;
INSERT INTO public.atlas_curriculum_reviews(user_id,binding_id,evidence_id,assessment_id,rubric_snapshot,criterion_results,review_ref) VALUES
 ('de000000-0000-4000-8000-000000000071','de000000-0000-4000-8000-000000000101','de000000-0000-4000-8000-000000000081','de000000-0000-4000-8000-000000000093','{"layout-1":"Explain visual hierarchy","layout-2":"Demonstrate contrast"}','{"layout-1":true,"layout-2":true}','review-new-assessment');
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'legacy review of replacement assessment remains untrusted');
RESET ROLE;
INSERT INTO public.atlas_studyflow_evidence(user_id,branch_id,roadmap_revision,item_id,evidence_text,created_at) VALUES ('de000000-0000-4000-8000-000000000071','graphic-design',1,'personal-layout','New attempt',now());
SET LOCAL ROLE authenticated;
SELECT is((SELECT mastered FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='layout'),false,'resubmission does not promote a legacy review');
RESET ROLE;
UPDATE public.atlas_studyflows SET revision=2 WHERE user_id='de000000-0000-4000-8000-000000000071' AND branch_id='graphic-design';
SET LOCAL ROLE authenticated;
SELECT is((SELECT demonstrated FROM public.atlas_curriculum_mastery_snapshot('graphic-design',1) WHERE module_id='poster'),false,'new revision does not promote a legacy review');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
