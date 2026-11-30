import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deriveAdaptiveRecovery } from "../src/lib/atlas/adaptiveRecovery";

const lesson = (id: string, prerequisites: string[] = []) => ({ id, title: id, exercise: "Practise", prerequisites });
const evidence = (id: string, branch_id = "graphic-design", roadmap_revision = 2) => ({ id: `e-${id}`, item_id: id, branch_id, roadmap_revision, created_at: "2026-11-30T10:00:00Z" });
const assessment = (id: string, decision: "needs_practice" | "developing" | "criteria_met" = "needs_practice", remainingGaps = ["Explain contrast"], roadmap_revision = 2) => ({ id: `a-${id}`, evidence_id: `e-${id}`, decision, remainingGaps, roadmap_revision, created_at: "2026-11-30T10:01:00Z", nextStep: "Try again" });
const base = { branchId: "graphic-design", roadmapBranchId: "graphic-design", revision: 2, lessons: [lesson("layout"), lesson("contrast"), lesson("poster", ["contrast"]), lesson("portfolio", ["poster"])], evidence: [evidence("layout"), evidence("contrast")], assessments: [assessment("layout"), assessment("contrast")] };

describe("adaptive personal roadmap recovery", () => {
  it("prioritizes a weak prerequisite with transitive downstream blockers", () => {
    const r = deriveAdaptiveRecovery(base)!;
    assert.equal(r.mastery.next?.lesson.id, "contrast");
    assert.equal(r.focus?.neededBy, 2);
    assert.deepEqual(r.mastery.blocked.map(e => e.lesson.id), ["poster", "portfolio"]);
  });
  it("counts exactly matching gaps across distinct current lessons, not repeated words", () => {
    const r = deriveAdaptiveRecovery({ ...base, assessments: [assessment("layout", "developing", ["explain  CONTRAST", "Explain contrast"]), assessment("contrast", "needs_practice", [" Explain contrast ", "Explain contrast"])] })!;
    assert.equal(r.focus?.sharedGaps.length, 1);
    assert.equal(r.focus?.sharedGaps[0].lessons, 2);
  });
  it("never calls related but unequal text a shared gap", () => {
    const r = deriveAdaptiveRecovery({ ...base, assessments: [assessment("layout", "developing", ["Contrast" ]), assessment("contrast", "needs_practice", ["Explain contrast"])] })!;
    assert.deepEqual(r.focus?.sharedGaps, []);
  });
  it("ignores stale revision and foreign branch evidence and unmatched assessments", () => {
    const r = deriveAdaptiveRecovery({ ...base, evidence: [evidence("layout", "business"), evidence("contrast", "graphic-design", 1)], assessments: base.assessments })!;
    assert.equal(r.mastery.next?.status, "not_started");
    assert.equal(r.mastery.met.size, 0);
    assert.deepEqual(r.focus?.sharedGaps, []);
  });
  it("does not recommend a descendant whose indirect prerequisite is unresolved", () => {
    const r = deriveAdaptiveRecovery({ ...base, evidence: [evidence("poster")], assessments: [assessment("poster", "criteria_met", [])] })!;
    assert.equal(r.mastery.next?.lesson.id, "contrast");
    assert.ok(r.mastery.blocked.some(e => e.lesson.id === "portfolio"));
  });
  it("handles awaiting assessment without inventing feedback", () => {
    const r = deriveAdaptiveRecovery({ ...base, evidence: [evidence("contrast")], assessments: [] })!;
    assert.equal(r.mastery.next?.status, "awaiting_assessment");
    assert.deepEqual(r.focus?.sharedGaps, []);
  });
  it("never changes the saved criteria-met decisions", () => {
    const r = deriveAdaptiveRecovery({ ...base, evidence: base.lessons.map(l => evidence(l.id)), assessments: base.lessons.map(l => assessment(l.id, "criteria_met", [])) })!;
    assert.equal(r.mastery.met.size, 4);
    assert.equal(r.mastery.next, null);
    assert.equal(r.focus, null);
  });
  it("rejects ambiguous latest snapshots rather than guessing recency", () => {
    assert.equal(deriveAdaptiveRecovery({ ...base, evidence: [...base.evidence, { ...evidence("contrast"), id: "new" }] }), null);
    assert.equal(deriveAdaptiveRecovery({ ...base, assessments: [...base.assessments, { ...assessment("contrast"), id: "second" }] }), null);
  });
  it("rejects missing prerequisites, cycles, and duplicate lessons", () => {
    for (const lessons of [[lesson("a", ["missing"])], [lesson("a", ["b"]), lesson("b", ["a"])], [lesson("a"), lesson("a")]]) {
      assert.equal(deriveAdaptiveRecovery({ ...base, lessons }), null);
    }
  });
  it("is branch generic and rejects mismatched roadmap scope", () => {
    assert.equal(deriveAdaptiveRecovery({ ...base, branchId: "business" }), null);
    assert.equal(deriveAdaptiveRecovery({ ...base, revision: 0 }), null);
    assert.equal(deriveAdaptiveRecovery({ ...base, branchId: "business", roadmapBranchId: "business", evidence: [], assessments: [] })?.mastery.next?.lesson.id, "contrast");
  });
});
