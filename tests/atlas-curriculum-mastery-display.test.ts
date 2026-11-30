import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canShowCurriculumMastery, readCurriculumMastery } from "../src/lib/atlas/curriculumMastery";
import type { LearningTrack } from "../src/lib/atlas/learningEngine";

const makeTrack = (branchId = "graphic-design"): LearningTrack => ({
  branchId, version: 1, title: "Design", starterIds: ["a", "b", "c", "d", "e"], equipmentGuidance: "Paper",
  modules: ["layout", "contrast"].map((id, i) => ({
    lesson: { id, title: id, minutes: 10, objectives: ["Learn"], teaching: ["Read"], example: "Example", walkthrough: ["Try"], practice: "Practice", checks: ["Show your work"], question: "Why?", answer: "Explain", recovery: "Retry", evidence: "Your work" },
    skills: [id], prerequisites: i ? ["layout"] : [], exampleKind: "text", criteria: [{ id: `${id}-1`, description: "Show your work" }],
  })),
});
const track = makeTrack();
const catalog = track.modules.map(m => ({ branch_id: track.branchId, track_version: 1, module_id: m.lesson.id, rubric: Object.fromEntries(m.criteria.map(c => [c.id,c.description])), prerequisites: [...m.prerequisites] }));
const snapshot = [{ module_id: "layout", demonstrated: true, prerequisites_met: true, mastered: true }, { module_id: "contrast", demonstrated: false, prerequisites_met: true, mastered: false }];
const gate = { enabled: true, access: "full", userId: "learner", branchId: track.branchId, track, busy: false, error: null };

describe("student curriculum mastery display", () => {
  it("shows only eligible full-access pilot learners", () => {
    assert.equal(canShowCurriculumMastery(gate), true);
    for (const change of [{ enabled: false }, { access: "preview" }, { access: "hidden" }, { userId: undefined }, { branchId: "web-development" }, { track: undefined }, { busy: true }, { error: "load failed" }]) {
      assert.equal(canShowCurriculumMastery({ ...gate, ...change }), false);
    }
  });
  it("uses only server-backed results in authored module order", () => {
    const result = readCurriculumMastery(track, catalog, [...snapshot].reverse());
    assert.deepEqual(result, { kind: "ready", entries: [{ id: "layout", title: "layout", state: "mastered" }, { id: "contrast", title: "contrast", state: "not_verified" }] });
  });
  it("does not promote demonstrated work when prerequisites are pending", () => {
    const result = readCurriculumMastery(track, catalog, [snapshot[0], { ...snapshot[1], demonstrated: true, prerequisites_met: false }]);
    assert.equal(result.kind === "ready" && result.entries[1].state, "prerequisites_pending");
  });
  it("distinguishes absent registration from zero demonstrated mastery", () => {
    assert.deepEqual(readCurriculumMastery(track, [], []), { kind: "unregistered" });
    assert.equal(readCurriculumMastery(track, catalog, snapshot.map(r => ({ ...r, demonstrated: false, mastered: false }))).kind, "ready");
  });
  it("rejects missing, extra, duplicate or unknown rows", () => {
    for (const rows of [[], [snapshot[0]], [...snapshot, snapshot[0]], [snapshot[0], snapshot[0]], [snapshot[0], { ...snapshot[1], module_id: "other" }]]) {
      assert.equal(readCurriculumMastery(track, catalog, rows).kind, "unavailable");
    }
    assert.equal(readCurriculumMastery(track, [catalog[0], catalog[0]], snapshot).kind, "unavailable");
  });
  it("rejects inconsistent and nonboolean decisions", () => {
    for (const row of [{ ...snapshot[0], mastered: false }, { ...snapshot[0], demonstrated: "true" }, { ...snapshot[0], prerequisites_met: false }]) {
      assert.equal(readCurriculumMastery(track, catalog, [row, snapshot[1]]).kind, "unavailable");
    }
    assert.equal(readCurriculumMastery(track, catalog, null).kind, "unavailable");
  });
  it("rejects rubric text, criterion IDs and prerequisite drift", () => {
    for (const row of [{ ...catalog[0], rubric: { "layout-1": "Other" } }, { ...catalog[0], rubric: { "other": "Show your work" } }, { ...catalog[0], prerequisites: ["contrast"] }]) {
      assert.equal(readCurriculumMastery(track, [row, catalog[1]], snapshot).kind, "unavailable");
    }
  });
  it("does not reuse a registration from a different branch or version", () => {
    assert.equal(readCurriculumMastery(makeTrack("business"), catalog, snapshot).kind, "unavailable");
    assert.equal(readCurriculumMastery({ ...track, version: 2 }, catalog, snapshot).kind, "unavailable");
  });
});
