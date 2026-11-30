import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recommendStudyFlowPractice, type StudyFlowLearningInput } from "../src/lib/atlas/studyFlowLearning";
import { WEB_LEARNING_TRACK } from "../src/lib/atlas/learningTracks";
import { deriveMastery } from "../src/lib/atlas/masteryRecovery";

const lesson = { id: "personal-html", title: "Semantic markup", objective: "Use HTML structure", exercise: "Practise", completionCriteria: "Show semantic markup", prerequisites: [] };
const attempt = { id: "attempt-1", item_id: lesson.id, branch_id: "web-development", roadmap_revision: 2, created_at: "2026-11-30T09:00:00Z" };
const assessment = { id: "assessment-1", evidence_id: attempt.id, roadmap_revision: 2, created_at: "2026-11-30T09:01:00Z", decision: "needs_practice" as const, remainingGaps: ["Improve semantic markup"], nextStep: "Try again" };
const base: StudyFlowLearningInput = { branchId: "web-development", roadmapBranchId: "web-development", revision: 2, track: WEB_LEARNING_TRACK, access: "full", lessons: [lesson], evidence: [attempt], assessments: [assessment] };

describe("StudyFlow authored practice recommendations", () => {
  it("uses saved gaps, without granting mastery", () => {
    const result = recommendStudyFlowPractice(base);
    assert.equal(result?.moduleId, "semantic-html");
    assert.equal(result?.reason, "saved_gap");
    assert.equal(deriveMastery(base.lessons, 2, base.evidence, base.assessments).met.size, 0);
  });
  it("never leaks guidance across hidden access, missing tracks, or mismatched branches", () => {
    assert.equal(recommendStudyFlowPractice({ ...base, access: "hidden" }), null);
    assert.equal(recommendStudyFlowPractice({ ...base, track: undefined }), null);
    assert.equal(recommendStudyFlowPractice({ ...base, branchId: "graphic-design" }), null);
    assert.equal(recommendStudyFlowPractice({ ...base, roadmapBranchId: "graphic-design" }), null);
  });
  it("does not reuse old assessments after resubmission", () => {
    assert.equal(recommendStudyFlowPractice({ ...base, evidence: [attempt, { ...attempt, id: "attempt-2", created_at: "2026-11-30T10:00:00Z" }] }), null);
  });
  it("does not claim a previous roadmap gap as current", () => {
    assert.equal(recommendStudyFlowPractice({ ...base, revision: 3 })?.reason, "lesson_topic");
  });
  it("does not recommend recovery after the latest criteria are met", () => {
    assert.equal(recommendStudyFlowPractice({ ...base, assessments: [{ ...assessment, decision: "criteria_met" }] }), null);
  });
  it("keeps preview within its visible curriculum", () => {
    const cssLesson = { ...lesson, title: "CSS layout", objective: "Responsive design", completionCriteria: "CSS layout" };
    const input = { ...base, lessons: [cssLesson], evidence: [], assessments: [] };
    assert.equal(recommendStudyFlowPractice(input)?.moduleId, "responsive-css");
    assert.equal(recommendStudyFlowPractice({ ...input, access: "preview" }), null);
    assert.ok(recommendStudyFlowPractice(input)?.prerequisiteTitles.length);
  });
  it("does not recommend an unrelated or ambiguous module", () => {
    const unrelated = { ...lesson, title: "Accounting", objective: "Record cash", completionCriteria: "Balanced ledger" };
    assert.equal(recommendStudyFlowPractice({ ...base, lessons: [unrelated], evidence: [], assessments: [] }), null);
    const ambiguous = { ...lesson, title: "Keyboard accessibility", objective: "Test", completionCriteria: "Keyboard accessibility" };
    assert.equal(recommendStudyFlowPractice({ ...base, lessons: [ambiguous], evidence: [], assessments: [] }), null);
  });
  it("ignores evidence from a different branch", () => {
    const result = recommendStudyFlowPractice({ ...base, evidence: [{ ...attempt, branch_id: "graphic-design" }] });
    assert.equal(result?.reason, "lesson_topic");
  });
  it("works with a non-code authored track without borrowing web skills", () => {
    const module = WEB_LEARNING_TRACK.modules[0];
    const track = { ...WEB_LEARNING_TRACK, branchId: "graphic-design", modules: [{ ...module, lesson: { ...module.lesson, id: "visual-hierarchy", title: "Visual hierarchy", practice: "Arrange a poster" }, skills: ["visual-hierarchy"], exampleKind: "text" as const }] };
    const designLesson = { ...lesson, title: "Visual hierarchy", objective: "Arrange a poster", completionCriteria: "Visual hierarchy" };
    const result = recommendStudyFlowPractice({ ...base, branchId: track.branchId, roadmapBranchId: track.branchId, track, lessons: [designLesson], evidence: [], assessments: [] });
    assert.equal(result?.moduleId, "visual-hierarchy");
    assert.deepEqual(result?.skills, ["visual-hierarchy"]);
  });
  it("does not bypass an unassessed roadmap prerequisite", () => {
    const prerequisite = { ...lesson, id: "intro", title: "Introduction", objective: "Start", completionCriteria: "Explain" };
    assert.equal(recommendStudyFlowPractice({ ...base, lessons: [prerequisite, { ...lesson, prerequisites: ["intro"] }] }), null);
  });
});
