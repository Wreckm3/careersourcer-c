/** Shared authored curriculum model. Metadata is not evidence of mastery. */
export type LearningModule = {
  id: string;
  title: string;
  minutes: number;
  objectives: readonly string[];
  teaching: readonly string[];
  example: string;
  walkthrough: readonly string[];
  practice: string;
  checks: readonly string[];
  question: string;
  answer: string;
  recovery: string;
  evidence: string;
};
export type LearningModuleEntry = {
  lesson: LearningModule;
  skills: readonly string[];
  prerequisites: readonly string[];
  exampleKind: "code" | "text";
  /** Stable only within the track version. Never a measured assessment result. */
  criteria: readonly { id: string; description: string }[];
};
export type LearningTrack = {
  branchId: string;
  version: number;
  title: string;
  starterIds: readonly string[];
  equipmentGuidance: string;
  modules: readonly LearningModuleEntry[];
};
export type LearningAccess = "hidden" | "preview" | "full";
export type LearningAccessInput = {
  enabled: boolean; signedIn: boolean; loading: boolean; branchId: string | null;
  starterIds: readonly string[]; completedIds: readonly string[]; tier: string;
};
const validId = (value: string) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
const uniqueIds = (values: readonly string[]) => values.every(validId) && new Set(values).size === values.length;
const nonempty = (value: string) => typeof value === "string" && value.trim().length > 0;

/** Reject invalid authored tracks at registration. Prerequisites refer to earlier modules only. */
export function validateLearningTrack(track: LearningTrack): void {
  if (!validId(track.branchId) || !Number.isSafeInteger(track.version) || track.version < 1 ||
      !nonempty(track.title) || !nonempty(track.equipmentGuidance) ||
      track.starterIds.length !== 5 || !uniqueIds(track.starterIds) || track.modules.length === 0) {
    throw new Error(`Invalid learning track: ${track.branchId}`);
  }
  const seen = new Set<string>();
  for (const entry of track.modules) {
    const m = entry.lesson;
    if (!validId(m.id) || seen.has(m.id) || !nonempty(m.title) || !Number.isFinite(m.minutes) || m.minutes <= 0 ||
        !entry.skills.length || !uniqueIds(entry.skills) || !uniqueIds(entry.prerequisites) ||
        !entry.prerequisites.every(id => seen.has(id)) || !["code", "text"].includes(entry.exampleKind) ||
        ![m.objectives, m.teaching, m.walkthrough, m.checks].every(items => items.length > 0 && items.every(nonempty)) ||
        ![m.example, m.practice, m.question, m.answer, m.recovery, m.evidence].every(nonempty) ||
        entry.criteria.length !== m.checks.length || !uniqueIds(entry.criteria.map(c => c.id)) ||
        !entry.criteria.every((c, index) => nonempty(c.description) && c.description === m.checks[index])) {
      throw new Error(`Invalid learning module: ${track.branchId}/${m.id}`);
    }
    seen.add(m.id);
  }
}

/** Branch identity is explicit: never fall back to a different branch's teaching. */
export function createLearningRegistry(tracks: readonly LearningTrack[]) {
  const byBranch = new Map<string, LearningTrack>();
  for (const track of tracks) {
    validateLearningTrack(track);
    if (byBranch.has(track.branchId)) throw new Error(`Duplicate learning track: ${track.branchId}`);
    byBranch.set(track.branchId, track);
  }
  return {
    get(branchId: string | null): LearningTrack | undefined { return branchId === null ? undefined : byBranch.get(branchId); },
  };
}

/** Presentation only. Bundled materials and client progress are not secure entitlements. */
export function resolveLearningAccess(track: Pick<LearningTrack, "branchId" | "starterIds"> | undefined, input: LearningAccessInput): LearningAccess {
  if (!track || !input.enabled || !input.signedIn || input.loading || input.branchId !== track.branchId) return "hidden";
  if (input.starterIds.length !== track.starterIds.length ||
      !track.starterIds.every((id, index) => input.starterIds[index] === id && input.completedIds.includes(id))) return "hidden";
  if (input.tier === "free") return "preview";
  return ["builder", "professional", "elite"].includes(input.tier) ? "full" : "hidden";
}
export function visibleLearningModules(track: LearningTrack, access: LearningAccess): readonly LearningModuleEntry[] {
  return access === "full" ? track.modules : access === "preview" ? track.modules.slice(0, 1) : [];
}
