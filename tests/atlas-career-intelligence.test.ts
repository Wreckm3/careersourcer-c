import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeCareerProgress, chooseCareerTools, chooseCareerExperiments, CAREER_TOOLS } from "../supabase/functions/_shared/atlas/careerIntelligence.ts";
import { CAREER_CATALOG } from "../supabase/functions/_shared/atlas/careerCatalog.ts";
import { technology } from "../src/data/curriculum/technology";
import { business } from "../src/data/curriculum/business";
import { creative } from "../src/data/curriculum/creative";
import { buildAtlasConversationInstructions } from "../supabase/functions/_shared/atlas/mentorProactivity.ts";

test("server catalog stays aligned with all authored branches and lesson IDs", () => {
  assert.deepEqual(CAREER_CATALOG.map(({id,lessons})=>({id,lessons})), [technology, business, creative].flatMap(c => c.branches.map(b => ({id:b.id,lessons:b.lessons.map(l=>({id:l.id,title:l.title}))}))));
  const ids = CAREER_CATALOG.flatMap(b => b.lessons.map(l => l.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const branch of CAREER_CATALOG) { assert.ok(CAREER_TOOLS.some(tool => tool.branches.includes(branch.id)), branch.id); assert.ok(branch.experiment, branch.id); }
});
test("progress combines branches, deduplicates IDs and never converts exposure into mastery", () => {
  const result = summarizeCareerProgress("freelancing", ["freelance-1", "web-1", "web-1", "game-2", "unknown"], [], []);
  assert.deepEqual(result.branches.map(b=>[b.branch,b.completedSessions]), [["web-development",1],["game-development",1],["freelancing",1]]);
  assert.equal(result.unmappedCompletedIds,1);
  assert.match(result.completionMeaning,/not a demonstrated skill/);
});
test("branch switch does not hide past progress and current-revision evidence is not mastery", () => {
  const plans=[{branch_id:"web-development",revision:2,roadmap_title:"Website practice"}];
  const evidence=[{branch_id:"web-development",roadmap_revision:1,item_id:"old"},{branch_id:"web-development",roadmap_revision:2,item_id:"a"},{branch_id:"web-development",roadmap_revision:2,item_id:"a"}];
  const result=summarizeCareerProgress("freelancing",[],plans,evidence);
  const web=result.branches.find(b=>b.branch==="web-development");
  assert.equal(web?.recentSubmittedItems,1);
  assert.equal(web?.plan,"Website practice");
  assert.equal(result.activeBranch,"freelancing");
  assert.match(result.evidenceWindow,/not mastery/);
});
test("missing data is not reported as no progress",()=>{
  const r=summarizeCareerProgress("freelancing",["web-1"],null,null);
  assert.equal(r.plansAvailable,false);assert.equal(r.evidenceAvailable,false);
  assert.equal(r.branches.find(b=>b.branch==="web-development")?.completedSessions,1);
});
test("all branches are represented in a bounded summary",()=>{
  const r=summarizeCareerProgress(null,CAREER_CATALOG.flatMap(b=>b.lessons.map(l=>l.id)),[],[]);
  assert.equal(r.branches.length,CAREER_CATALOG.length);
  assert.ok(JSON.stringify(r).length<6000);
  const compact=summarizeCareerProgress(null,CAREER_CATALOG.flatMap(b=>b.lessons.map(l=>l.id)),[],[],true);
  assert.equal(compact.branches.length,r.branches.length);
  assert.ok(JSON.stringify(compact).length<3000);
});
test("Pro tools follow the requested task instead of the selected branch",()=>{
  const game=chooseCareerTools("pro","freelancing","I need a 3D character for Unity");
  assert.deepEqual(game.map(t=>t.name),["Tripo AI","Meshy"]);
  assert.equal(chooseCareerTools("pro","game-development","Build a client website with Lovable")[0]?.name,"Lovable");
  assert.equal(chooseCareerTools("pro",null,"What is photosynthesis?").length,0);
  for (const level of ["guide","lite","smart"]) assert.deepEqual(chooseCareerTools(level,"game-development","Tripo AI"),[]);
});
test("cross-branch and Pro workflow guidance are conversation-native and gated",()=>{
  for (const level of ["guide","lite","smart","pro"]) {
    const p=buildAtlasConversationInstructions(level,{},null,"mentorship","");
    assert.match(p,/selected branch is a focus, not a restriction/);
    assert.equal(p.includes("Pro workflow:"),level==="pro");
  }
  assert.doesNotMatch(buildAtlasConversationInstructions("pro",{},null,"research",""),/Pro workflow:/);
});

test("Pro monetization guidance prefers a deliverable branch over generic freelancing",()=>{
  const progress=summarizeCareerProgress("freelancing",["freelance-1","web-1","web-2","web-3"],[],[]);
  const hints=chooseCareerExperiments("pro",progress,"I want to earn from freelancing");
  assert.equal(hints[0]?.branch,"web-development");
  assert.match(hints[0]?.title ?? "",/landing page/i);
  assert.deepEqual(chooseCareerExperiments("smart",progress,"earn money"),[]);
  assert.deepEqual(chooseCareerExperiments("pro",summarizeCareerProgress("game-development",["game-1"],[],[]),"What is gravity?"),[]);
});
