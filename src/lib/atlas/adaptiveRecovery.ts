import { deriveMastery, type MasteryAssessment, type MasteryEvidence, type MasteryLesson } from "./masteryRecovery";

type Input = {
  branchId: string | null;
  roadmapBranchId: string | null;
  revision: number;
  lessons: readonly MasteryLesson[];
  evidence: readonly (MasteryEvidence & { branch_id: string })[];
  assessments: readonly MasteryAssessment[];
};

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const weak = (decision: string) => decision === "needs_practice" || decision === "developing";

/** Advisory ordering of personal roadmap work, not curriculum mastery or entitlement.
 * Inputs must be the current owner-scoped latest-attempt snapshot, not history. */
export function deriveAdaptiveRecovery(input: Input) {
  const { branchId, roadmapBranchId, revision, lessons } = input;
  if (!branchId || branchId !== roadmapBranchId || !Number.isSafeInteger(revision) || revision < 1 || !lessons.length) return null;
  const byId = new Map(lessons.map(lesson => [lesson.id, lesson]));
  if (byId.size !== lessons.length) return null;
  const ancestors = new Map<string, Set<string>>();
  const visiting = new Set<string>();
  function visit(id: string): Set<string> | null {
    const known = ancestors.get(id);
    if (known) return known;
    const lesson = byId.get(id);
    if (!lesson || visiting.has(id)) return null;
    visiting.add(id);
    const result = new Set<string>();
    for (const p of lesson.prerequisites) {
      const parent = visit(p);
      if (!parent) return null;
      result.add(p);
      for (const a of parent) result.add(a);
    }
    visiting.delete(id);
    ancestors.set(id, result);
    return result;
  }
  if (lessons.some(lesson => !visit(lesson.id))) return null;
  const evidence = input.evidence.filter(e => e.branch_id === branchId && e.roadmap_revision === revision && byId.has(e.item_id));
  const ids = new Set(evidence.map(e => e.id));
  // The RPC promises exactly one latest attempt and at most one assessment per item.
  // Do not guess ordering on a malformed snapshot or turn history into new guidance.
  if (ids.size !== evidence.length || new Set(evidence.map(e => e.item_id)).size !== evidence.length) return null;
  const assessments = input.assessments.filter(a => a.roadmap_revision === revision && ids.has(a.evidence_id));
  if (new Set(assessments.map(a => a.evidence_id)).size !== assessments.length) return null;
  const baseline = deriveMastery(lessons, revision, evidence, assessments);
  const gapSets = new Map<string, Set<string>>();
  for (const entry of baseline.entries) {
    if (!weak(entry.status) || !entry.assessment) continue;
    for (const gap of entry.assessment.remainingGaps) {
      const key = normalize(gap);
      if (!key) continue;
      const set = gapSets.get(key) ?? new Set<string>();
      set.add(entry.lesson.id);
      gapSets.set(key, set);
    }
  }
  const unfinished = baseline.entries.filter(entry => entry.status !== "criteria_met");
  const ready = unfinished.filter(entry => [...ancestors.get(entry.lesson.id)!].every(id => baseline.met.has(id)));
  const blocked = unfinished.filter(entry => !ready.includes(entry));
  const ranked = ready.map((entry, order) => {
    const neededBy = blocked.filter(other => ancestors.get(other.lesson.id)!.has(entry.lesson.id)).length;
    const gaps = weak(entry.status) ? entry.assessment?.remainingGaps ?? [] : [];
    const sharedGaps = [...new Map(gaps.filter(gap => (gapSets.get(normalize(gap))?.size ?? 0) > 1)
      .map(gap => [normalize(gap), { text: gap, lessons: gapSets.get(normalize(gap))!.size }])).values()];
    const priority = weak(entry.status) ? 2 : entry.status === "not_started" ? 1 : 0;
    return { entry, neededBy, sharedGaps, priority, order };
  }).sort((a, b) => b.neededBy - a.neededBy || b.sharedGaps.length - a.sharedGaps.length || b.priority - a.priority || a.order - b.order);
  const chosen = ranked[0];
  return {
    mastery: { ...baseline, next: chosen?.entry ?? null, blocked },
    focus: chosen ? { lessonId: chosen.entry.lesson.id, neededBy: chosen.neededBy, sharedGaps: chosen.sharedGaps } : null,
  };
}
