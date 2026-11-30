import test from "node:test";
import assert from "node:assert/strict";
import { createLearningRegistry, resolveLearningAccess, visibleLearningModules, validateLearningTrack, type LearningTrack } from "../src/lib/atlas/learningEngine.ts";
import { WEB_LEARNING_TRACK, learningRegistry } from "../src/lib/atlas/learningTracks.ts";
import { WEB_MODULES } from "../src/lib/atlas/webLearningPilot.ts";

const web = WEB_LEARNING_TRACK;
const base = { enabled: true, signedIn: true, loading: false, branchId: web.branchId, starterIds: web.starterIds, completedIds: web.starterIds, tier: "builder" };
// Synthetic non-code branch fixture: no production curriculum or extra enabled branch.
const design: LearningTrack = {
  branchId: "fixture-design", version: 1, title: "Design fixture",
  starterIds: ["d-1", "d-2", "d-3", "d-4", "d-5"], equipmentGuidance: "Paper and pencil are sufficient.",
  modules: [{ lesson: { id: "composition", title: "Visual hierarchy", minutes: 30,
    objectives: ["Identify a focal point"], teaching: ["Use size and contrast to direct attention."],
    example: "A headline above a smaller caption.", walkthrough: ["Sketch three sizes."],
    practice: "Sketch a poster.", checks: ["One clear focal point."], question: "What draws attention?",
    answer: "Contrast.", recovery: "Remove competing emphasis.", evidence: "Keep two sketches." },
    skills: ["visual-hierarchy"], prerequisites: [], exampleKind: "text", criteria: [{ id: "focal-point", description: "One clear focal point." }] }],
};
test("web track preserves all existing authored modules and stable discovery IDs", () => {
  assert.deepEqual(web.modules.map(m => m.lesson), WEB_MODULES);
  assert.equal(web.modules.length, 6);
  assert.equal(web.version, 1);
  assert.equal(learningRegistry.get("web-development"), web);
  assert.equal(learningRegistry.get("game-development"), undefined);
  assert.equal(learningRegistry.get(null), undefined);
});
test("branch-agnostic registry supports a distinct non-code track", () => {
  const registry = createLearningRegistry([web, design]);
  const track = registry.get(design.branchId);
  assert.equal(track, design);
  const input = { ...base, branchId: design.branchId, starterIds: design.starterIds, completedIds: design.starterIds };
  assert.equal(resolveLearningAccess(track, input), "full");
  assert.equal(resolveLearningAccess(track, base), "hidden");
  assert.equal(resolveLearningAccess(web, input), "hidden");
  assert.equal(visibleLearningModules(design, "full")[0].exampleKind, "text");
  assert.equal(visibleLearningModules(design, "full")[0].skills[0], "visual-hierarchy");
});
test("presentation gates reject incomplete, swapped, forged and stale discovery IDs", () => {
  for (const override of [{enabled:false}, {signedIn:false}, {loading:true}, {branchId:null}, {branchId:"game-development"}, {starterIds:design.starterIds,completedIds:design.starterIds}, {starterIds:[...web.starterIds].reverse()}, {starterIds:Array(5).fill("web-1")}, {completedIds:web.starterIds.slice(1)}, {tier:"unknown"}]) {
    assert.equal(resolveLearningAccess(web, {...base,...override}), "hidden");
  }
  assert.equal(resolveLearningAccess(undefined,base),"hidden");
  assert.equal(resolveLearningAccess(web,{...base,tier:"free"}),"preview");
  for (const tier of ["builder","professional","elite"]) assert.equal(resolveLearningAccess(web,{...base,tier}),"full");
  assert.equal(visibleLearningModules(web,"preview").length,1);
  assert.equal(visibleLearningModules(web,"hidden").length,0);
  assert.equal(visibleLearningModules(web,"full").length,6);
});
test("authoring validation rejects duplicate tracks, missing criteria and invalid prerequisites", () => {
  assert.throws(() => createLearningRegistry([web, web]));
  assert.throws(() => validateLearningTrack({...design, starterIds:["d-1","d-1","d-3","d-4","d-5"]}));
  assert.throws(() => validateLearningTrack({...design, modules:[]}));
  const m = design.modules[0];
  for (const entry of [{...m, prerequisites:["composition"]},{...m,prerequisites:["missing"]},{...m,criteria:[]},{...m,criteria:[{id:"focal-point",description:"Different criterion"}]},{...m,skills:[]}]) {
    assert.throws(() => validateLearningTrack({...design,modules:[entry]}));
  }
  assert.throws(() => validateLearningTrack({...design, modules:[m,m]}));
});
