import assert from "node:assert/strict";
import test from "node:test";
import { EXPANDED_LEARNING_TRACKS } from "../src/lib/atlas/expandedLearningTracks.ts";
import { validateLearningTrack, resolveLearningAccess, visibleLearningModules } from "../src/lib/atlas/learningEngine.ts";
import { learningRegistry, WEB_LEARNING_TRACK } from "../src/lib/atlas/learningTracks.ts";
import { technology } from "../src/data/curriculum/technology.ts";
import { business } from "../src/data/curriculum/business.ts";
import { creative } from "../src/data/curriculum/creative.ts";

const branches = [technology, business, creative].flatMap(category => category.branches);
for (const track of EXPANDED_LEARNING_TRACKS) {
  test(`${track.branchId}: authentic starter IDs and distinct registered track`, () => {
    const branch = branches.find(b => b.id === track.branchId);
    assert.ok(branch);
    assert.deepEqual(track.starterIds, branch.lessons.slice(0, 5).map(l => l.id));
    assert.equal(learningRegistry.get(track.branchId), track);
    assert.equal(track.version, 1);
    assert.equal(track.modules.length, 4);
    validateLearningTrack(track);
  });
  test(`${track.branchId}: access remains branch-specific and fail-closed`, () => {
    const input = { enabled: true, signedIn: true, loading: false, branchId: track.branchId, starterIds: track.starterIds, completedIds: track.starterIds, tier: "builder" };
    assert.equal(resolveLearningAccess(track, input), "full");
    assert.equal(resolveLearningAccess(track, {...input, tier: "free"}), "preview");
    assert.equal(visibleLearningModules(track, "preview").length, 1);
    assert.equal(visibleLearningModules(track, "full").length, 4);
    for (const override of [{enabled:false}, {signedIn:false}, {loading:true}, {tier:"unknown"}, {branchId:WEB_LEARNING_TRACK.branchId}, {starterIds:WEB_LEARNING_TRACK.starterIds,completedIds:WEB_LEARNING_TRACK.starterIds}, {completedIds:track.starterIds.slice(0,4)}, {starterIds:[...track.starterIds].reverse()}]) {
      assert.equal(resolveLearningAccess(track, {...input,...override}), "hidden");
    }
  });
  test(`${track.branchId}: authored rubrics, prerequisite chain and usable evidence`, () => {
    const seen = new Set<string>();
    for (const [index, entry] of track.modules.entries()) {
      const lesson = entry.lesson;
      assert.deepEqual(entry.prerequisites, index ? [track.modules[index - 1].lesson.id] : []);
      assert.equal(entry.criteria.length, 4);
      for (const [i, criterion] of entry.criteria.entries()) {
        assert.equal(criterion.id, `${lesson.id}-criterion-${i+1}`);
        assert.equal(criterion.description, lesson.checks[i]);
        assert.match(criterion.id, /^[a-z0-9][a-z0-9-]{0,79}$/);
        assert.ok(criterion.description.trim().length >= 10 && criterion.description.length <= 600);
        assert.ok(!seen.has(criterion.id));
        seen.add(criterion.id);
      }
      assert.ok(lesson.teaching.length >= 3 && lesson.walkthrough.length >= 3 && lesson.objectives.length >= 2);
      assert.ok(lesson.practice.length >= 40 && lesson.evidence.length >= 30 && lesson.recovery.length >= 30);
    }
  });
}
test("web version remains intact and unexpanded branches remain unsupported", () => {
  assert.equal(learningRegistry.get("web-development"), WEB_LEARNING_TRACK);
  assert.equal(WEB_LEARNING_TRACK.version, 1);
  assert.equal(WEB_LEARNING_TRACK.modules.length, 6);
  for (const id of ["app-development", "ui-ux-design", "cybersecurity", "video-editing", "personal-finance", "unknown"]) assert.equal(learningRegistry.get(id), undefined);
});
test("module and rubric identifiers are globally distinct across all authored tracks", () => {
  const modules = [WEB_LEARNING_TRACK, ...EXPANDED_LEARNING_TRACKS].flatMap(t => t.modules);
  assert.equal(new Set(modules.map(m => m.lesson.id)).size, modules.length);
  const ids = modules.flatMap(m => m.criteria.map(c => c.id));
  assert.equal(new Set(ids).size, ids.length);
});
