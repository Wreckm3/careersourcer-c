/** Client response isolation only. Database authorization remains authoritative. */
export function studyFlowScope(userId: string | undefined, branchId: string | null, loading: boolean): string | null {
  return !loading && userId && branchId ? JSON.stringify([userId, branchId]) : null;
}

export function canRenderStudyFlow(current: string | null, loaded: string | null, loading: boolean): boolean {
  return current !== null && current === loaded && !loading;
}

/** Epoch changes invalidate even A -> B -> A responses. A single operation may
 * run per active scope; stale completion cannot clear a newer operation. */
export function createStudyFlowScopeGuard() {
  let active: string | null = null;
  let epoch = 0;
  let busy = false;
  const activate = (scope: string | null) => { active = scope; epoch += 1; busy = false; };
  const capture = (scope: string | null) => {
    const version = epoch;
    return () => scope !== null && active === scope && epoch === version;
  };
  return {
    activate,
    capture,
    begin(scope: string | null) {
      const current = capture(scope);
      if (!current() || busy) return null;
      busy = true;
      let finished = false;
      return { current, finish() {
        if (!finished && current()) busy = false;
        finished = true;
      } };
    },
  };
}

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** Existing RPC returns complete rows via to_jsonb; never attach another
 * authenticated learner's result to a previously loaded roadmap. */
export function matchesStudyFlowSnapshotScope(value: unknown, userId: string, branchId: string, revision: number): boolean {
  if (!record(value) || !Array.isArray(value.evidence) || !Array.isArray(value.assessments)) return false;
  const scoped = (row: unknown): row is Record<string, unknown> => record(row) && row.user_id === userId && row.branch_id === branchId && row.roadmap_revision === revision;
  const ids = new Set<string>();
  for (const evidence of value.evidence) {
    if (!scoped(evidence) || typeof evidence.id !== "string" || !evidence.id || ids.has(evidence.id)) return false;
    ids.add(evidence.id);
  }
  const assessed = new Set<string>();
  for (const assessment of value.assessments) {
    if (!scoped(assessment) || typeof assessment.evidence_id !== "string" || !ids.has(assessment.evidence_id) || assessed.has(assessment.evidence_id)) return false;
    assessed.add(assessment.evidence_id);
  }
  return true;
}
