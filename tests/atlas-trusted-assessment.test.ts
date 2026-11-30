import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  validateCriterionResults,
  validateCurriculumModules,
} from "../supabase/functions/_shared/atlas/trustedAssessment";

const web = { moduleId: "semantic-html", criteria: [{ criterionId: "structure", description: "Use semantic elements to structure a page." }], prerequisites: [] };
const design = { moduleId: "poster-layout", criteria: [{ criterionId: "contrast", description: "Demonstrate contrast in a poster composition." }], prerequisites: [] };
const business = { moduleId: "cash-flow", criteria: [{ criterionId: "record", description: "Explain the cash flow recorded in a ledger." }], prerequisites: [] };
const met = { criterionId: "structure", decision: "met", supportingEvidence: "The submitted page uses headings and landmarks.", identifiedGaps: "", recommendedCorrectivePractice: "" };

describe("trusted curriculum deterministic preflight", () => {
  it("accepts fictional Web Development, Graphic Design and Business rubrics independently", () => {
    for (const module of [web, design, business]) assert.equal(validateCurriculumModules([module])[0].moduleId, module.moduleId);
  });
  it("accepts a complete ordered or unordered acyclic curriculum", () => {
    const next = { ...design, prerequisites: [web.moduleId] };
    assert.equal(validateCurriculumModules([next, web]).length, 2);
  });
  it("rejects duplicate module or criterion identifiers", () => {
    assert.throws(() => validateCurriculumModules([web, web]), /Duplicate module/);
    assert.throws(() => validateCurriculumModules([{ ...web, criteria: [...web.criteria, web.criteria[0]] }]), /Duplicate criterion/);
    assert.throws(() => validateCurriculumModules([web, { ...design, criteria: web.criteria }]), /Duplicate criterion/);
  });
  it("rejects empty or meaningless rubric descriptions and unexpected fields", () => {
    for (const description of ["", "ok", "123456789012"]) {
      assert.throws(() => validateCurriculumModules([{ ...web, criteria: [{ criterionId: "test", description }] }]));
    }
    assert.throws(() => validateCurriculumModules([{ ...web, extra: true }]), /fields/);
  });
  it("rejects missing, duplicate, self and transitive cyclic prerequisites", () => {
    assert.throws(() => validateCurriculumModules([{ ...web, prerequisites: ["unknown"] }]), /Unknown/);
    assert.throws(() => validateCurriculumModules([{ ...web, prerequisites: ["missing", "missing"] }]), /Duplicate/);
    assert.throws(() => validateCurriculumModules([{ ...web, prerequisites: [web.moduleId] }]), /Cyclic/);
    assert.throws(() => validateCurriculumModules([{ ...web, prerequisites: [design.moduleId] }, { ...design, prerequisites: [web.moduleId] }]), /Cyclic/);
  });
});

describe("trusted criterion result preflight", () => {
  it("accepts exact results and leaves decisions explicit", () => {
    assert.equal(validateCriterionResults(web.criteria, [met])[0].decision, "met");
    const insufficient = { ...met, decision: "insufficient_evidence", supportingEvidence: "", identifiedGaps: "No page was submitted.", recommendedCorrectivePractice: "Submit a page using landmarks." };
    assert.equal(validateCriterionResults(web.criteria, [insufficient])[0].decision, "insufficient_evidence");
    assert.equal(validateCriterionResults(web.criteria, [{ ...insufficient, decision: "not_met" }])[0].decision, "not_met");
  });
  it("rejects missing, duplicated, unknown and extra criterion fields", () => {
    const two = [...web.criteria, { criterionId: "forms", description: "Label controls in a form." }];
    assert.throws(() => validateCriterionResults(two, [met]), /Incomplete/);
    assert.throws(() => validateCriterionResults(two, [met, met]), /duplicate/);
    assert.throws(() => validateCriterionResults(web.criteria, [{ ...met, criterionId: "other" }]), /Unknown/);
    assert.throws(() => validateCriterionResults(web.criteria, [{ ...met, trusted: true }]), /fields/);
  });
  it("requires evidence for met and gaps and corrective practice for other decisions", () => {
    assert.throws(() => validateCriterionResults(web.criteria, [{ ...met, supportingEvidence: " " }]));
    assert.throws(() => validateCriterionResults(web.criteria, [{ ...met, decision: "insufficient_evidence" }]));
    assert.throws(() => validateCriterionResults(web.criteria, [{ ...met, decision: "not_met", identifiedGaps: "Not shown", recommendedCorrectivePractice: "" }]));
    assert.throws(() => validateCriterionResults(web.criteria, [{ ...met, decision: "mastered" }]));
  });
});
