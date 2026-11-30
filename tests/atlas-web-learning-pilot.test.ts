import test from "node:test";
import assert from "node:assert/strict";
import { WEB_MODULES, webPilotAccess } from "../src/lib/atlas/webLearningPilot.ts";
const ids = ["web-1", "web-2", "web-3", "web-4", "web-5"];
const base = {enabled:true,branchId:"web-development",starterIds:ids,completedIds:ids,tier:"builder",loading:false,signedIn:true};
test("pilot gates default-off, auth, branch, loading and all five distinct discovery sessions", () => {
  for(const override of [{enabled:false},{signedIn:false},{loading:true},{branchId:"game-development"},{starterIds:[]},{starterIds:Array(5).fill("web-1")},{completedIds:ids.slice(0,4)},{completedIds:["other-1","other-2","other-3","other-4","other-5"]}]) assert.equal(webPilotAccess({...base,...override}),"hidden");
});
test("free preview and all three paid tiers; unknown tier fails closed", () => {
  assert.equal(webPilotAccess({...base,tier:"free"}),"preview");
  for(const tier of ["builder","professional","elite"]) assert.equal(webPilotAccess({...base,tier}),"full");
  assert.equal(webPilotAccess({...base,tier:"unexpected"}),"hidden");
});
test("six unique authored modules with teaching, examples, exercises, recovery and evidence", () => {
  assert.equal(WEB_MODULES.length,6);
  assert.equal(new Set(WEB_MODULES.map(m=>m.id)).size,6);
  for(const m of WEB_MODULES){assert.ok(m.teaching.length>=3);assert.ok(m.objectives.length>=2);assert.ok(m.walkthrough.length>=3);assert.ok(m.checks.length>=4);assert.ok(m.minutes>=20 && m.minutes<=240);for(const s of [m.example,m.practice,m.question,m.answer,m.recovery,m.evidence]) assert.ok(s.trim().length>30);}
  assert.equal(WEB_MODULES.at(-1)?.id,"independent-capstone");
});
