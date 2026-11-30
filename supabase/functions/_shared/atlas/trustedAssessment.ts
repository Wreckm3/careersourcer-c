/** Deterministic preflight only. The database must revalidate at the trusted write boundary. */
export type CriterionDecision = "met" | "not_met" | "insufficient_evidence";
export type CurriculumCriterion = { criterionId: string; description: string };
export type CurriculumModule = { moduleId: string; criteria: CurriculumCriterion[]; prerequisites: string[] };
export type CriterionResult = {
  criterionId: string;
  decision: CriterionDecision;
  supportingEvidence: string;
  identifiedGaps: string;
  recommendedCorrectivePractice: string;
};

const identifier = /^[a-z0-9][a-z0-9-]{0,79}$/;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): void {
  const actual = Object.keys(value);
  if (actual.length !== keys.length || actual.some((key) => !keys.includes(key))) {
    throw new Error("Unexpected or missing fields");
  }
}

function text(value: unknown, min: number, max: number): string {
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    throw new Error("Invalid text");
  }
  return value.trim();
}

function validId(value: unknown): string {
  if (typeof value !== "string" || !identifier.test(value)) throw new Error("Invalid identifier");
  return value;
}

/** Validate a complete immutable version as a unit so references and cycles cannot be hidden. */
export function validateCurriculumModules(input: unknown): CurriculumModule[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > 200) throw new Error("Invalid curriculum modules");
  const moduleIds = new Set<string>();
  const criterionIds = new Set<string>();
  const modules = input.map((item): CurriculumModule => {
    const module = object(item);
    exactKeys(module, ["moduleId", "criteria", "prerequisites"]);
    const moduleId = validId(module.moduleId);
    if (moduleIds.has(moduleId)) throw new Error("Duplicate module ID");
    moduleIds.add(moduleId);
    if (!Array.isArray(module.criteria) || module.criteria.length < 1 || module.criteria.length > 40) throw new Error("Invalid rubric criteria");
    const criteria = module.criteria.map((item): CurriculumCriterion => {
      const criterion = object(item);
      exactKeys(criterion, ["criterionId", "description"]);
      const criterionId = validId(criterion.criterionId);
      if (criterionIds.has(criterionId)) throw new Error("Duplicate criterion ID");
      criterionIds.add(criterionId);
      // A length/letter check is a minimum quality gate, not proof of educational quality.
      const description = text(criterion.description, 10, 600);
      if (!/[a-zA-Z]/.test(description)) throw new Error("Invalid criterion description");
      return { criterionId, description };
    });
    if (!Array.isArray(module.prerequisites) || module.prerequisites.length > 20) throw new Error("Invalid prerequisites");
    const prerequisites = module.prerequisites.map(validId);
    if (new Set(prerequisites).size !== prerequisites.length) throw new Error("Duplicate prerequisite");
    return { moduleId, criteria, prerequisites };
  });
  const byId = new Map(modules.map((module) => [module.moduleId, module]));
  const state = new Map<string, "visiting" | "done">();
  const visit = (moduleId: string): void => {
    if (state.get(moduleId) === "visiting") throw new Error("Cyclic prerequisite");
    if (state.get(moduleId) === "done") return;
    const module = byId.get(moduleId);
    if (!module) throw new Error("Unknown prerequisite");
    state.set(moduleId, "visiting");
    for (const dependency of module.prerequisites) visit(dependency);
    state.set(moduleId, "done");
  };
  for (const module of modules) visit(module.moduleId);
  return modules;
}

/** Returns checked descriptions and decisions, never a mastery decision. */
export function validateCriterionResults(criteria: readonly CurriculumCriterion[], input: unknown): CriterionResult[] {
  if (!criteria.length || new Set(criteria.map((criterion) => criterion.criterionId)).size !== criteria.length) {
    throw new Error("Invalid registered rubric");
  }
  const expected = new Set(criteria.map((criterion) => criterion.criterionId));
  if (!Array.isArray(input) || input.length !== expected.size) throw new Error("Incomplete criterion results");
  const seen = new Set<string>();
  return input.map((item): CriterionResult => {
    const result = object(item);
    exactKeys(result, ["criterionId", "decision", "supportingEvidence", "identifiedGaps", "recommendedCorrectivePractice"]);
    const criterionId = validId(result.criterionId);
    if (!expected.has(criterionId) || seen.has(criterionId)) throw new Error("Unknown or duplicate criterion");
    seen.add(criterionId);
    if (result.decision !== "met" && result.decision !== "not_met" && result.decision !== "insufficient_evidence") {
      throw new Error("Invalid criterion decision");
    }
    const supportingEvidence = text(result.supportingEvidence, result.decision === "met" ? 1 : 0, 1000);
    const identifiedGaps = text(result.identifiedGaps, result.decision === "met" ? 0 : 1, 1000);
    const recommendedCorrectivePractice = text(result.recommendedCorrectivePractice, result.decision === "met" ? 0 : 1, 1000);
    return { criterionId, decision: result.decision, supportingEvidence, identifiedGaps, recommendedCorrectivePractice };
  });
}
