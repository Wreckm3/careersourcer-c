import test from "node:test";
import assert from "node:assert/strict";
import { studyFlowScope, canRenderStudyFlow, createStudyFlowScopeGuard, matchesStudyFlowSnapshotScope } from "../src/lib/atlas/studyFlowScope.ts";
const a = studyFlowScope("a", "web", false)!;
const b = studyFlowScope("b", "web", false)!;
const c = studyFlowScope("a", "game", false)!;

test("scope requires resolved authentication and a branch", () => {
  assert.equal(studyFlowScope(undefined, "web", false), null);
  assert.equal(studyFlowScope("a", null, false), null);
  assert.equal(studyFlowScope("a", "web", true), null);
  assert.notEqual(a, b); assert.notEqual(a, c);
});
test("render gate fails closed until current scope is loaded", () => {
  assert.equal(canRenderStudyFlow(a, a, false), true);
  assert.equal(canRenderStudyFlow(a, a, true), false);
  for (const loaded of [b, c, null]) assert.equal(canRenderStudyFlow(a, loaded, false), false);
  assert.equal(canRenderStudyFlow(null, null, false), false);
});
test("an account switch invalidates pending responses", () => {
  const g = createStudyFlowScopeGuard(); g.activate(a); const old = g.capture(a);
  assert.equal(old(), true); g.activate(b); assert.equal(old(), false); assert.equal(g.capture(b)(), true);
});
test("branch switch and return do not resurrect old responses", () => {
  const g = createStudyFlowScopeGuard(); g.activate(a); const old = g.capture(a);
  g.activate(c); g.activate(a); assert.equal(old(), false); assert.equal(g.capture(a)(), true);
});
test("logout and unmount invalidate outstanding work", () => {
  const g = createStudyFlowScopeGuard(); g.activate(a); const old = g.capture(a);
  g.activate(null); assert.equal(old(), false); assert.equal(g.begin(null), null); assert.equal(g.begin(a), null);
});
test("duplicate operations are rejected until completion", () => {
  const g = createStudyFlowScopeGuard(); g.activate(a); const first = g.begin(a)!;
  assert.equal(g.begin(a), null); first.finish(); const second = g.begin(a)!; first.finish();
  assert.equal(g.begin(a), null); second.finish(); assert.ok(g.begin(a));
});
test("stale completion cannot release a new account's operation", () => {
  const g = createStudyFlowScopeGuard(); g.activate(a); const old = g.begin(a)!;
  g.activate(b); const next = g.begin(b)!; old.finish(); assert.equal(g.begin(b), null);
  next.finish(); assert.ok(g.begin(b));
});
const e = { id: "e", user_id: "a", branch_id: "web", roadmap_revision: 1 };
const r = { ...e, id: "r", evidence_id: "e" };
const valid = { evidence: [e], assessments: [r] };
const check = (snapshot: unknown) => matchesStudyFlowSnapshotScope(snapshot, "a", "web", 1);
test("only owner, branch and revision matched snapshot rows are accepted", () => {
  assert.equal(check(valid), true); assert.equal(check({ evidence: [], assessments: [] }), true);
  for (const change of [{user_id:"b"},{branch_id:"game"},{roadmap_revision:2}]) {
    assert.equal(check({evidence:[{...e,...change}],assessments:[r]}),false);
    assert.equal(check({evidence:[e],assessments:[{...r,...change}]}),false);
  }
});
test("malformed, duplicate and unlinked snapshot rows fail closed", () => {
  for (const snapshot of [null, {}, {evidence:[null],assessments:[]}, {evidence:[e,e],assessments:[]}, {evidence:[e],assessments:[r,r]}, {evidence:[],assessments:[r]}, {evidence:[e],assessments:[{...r,evidence_id:"other"}]}]) assert.equal(check(snapshot),false);
});
