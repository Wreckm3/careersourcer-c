import type { LearningTrack } from "./learningEngine";

/** Display only. Never synthesize a mastery decision from local progress. */
export type CurriculumMasteryState = "mastered" | "prerequisites_pending" | "not_verified";
export type CurriculumMasteryEntry = { id: string; title: string; state: CurriculumMasteryState };
export type CurriculumMasteryResult =
  | { kind: "unregistered" | "unavailable" }
  | { kind: "ready"; entries: CurriculumMasteryEntry[] };

type Track = Pick<LearningTrack, "branchId" | "version" | "modules">;
const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

export function canShowCurriculumMastery(input: {
  enabled: boolean; access: string; userId: string | undefined; branchId: string | null;
  track: Track | undefined; busy: boolean; error: string | null;
}): boolean {
  return input.enabled && input.access === "full" && !!input.userId && !!input.track &&
    input.branchId === input.track.branchId && !input.busy && !input.error;
}

/** Require the registered immutable rubric and prerequisites to match the authored
 * version exactly. A topic or module ID match alone is not a valid mapping. */
export function readCurriculumMastery(track: Track, catalog: unknown, snapshot: unknown): CurriculumMasteryResult {
  const unavailable = { kind: "unavailable" } as const;
  if (!Array.isArray(catalog) || !Array.isArray(snapshot)) return unavailable;
  if (catalog.length === 0 && snapshot.length === 0) return { kind: "unregistered" };
  if (catalog.length !== track.modules.length || snapshot.length !== track.modules.length) return unavailable;
  const catalogById = new Map<string, Record<string, unknown>>();
  const snapshotById = new Map<string, Record<string, unknown>>();
  for (const row of catalog) {
    if (!isRecord(row) || typeof row.module_id !== "string" || catalogById.has(row.module_id) ||
        row.branch_id !== track.branchId || row.track_version !== track.version) return unavailable;
    catalogById.set(row.module_id, row);
  }
  for (const row of snapshot) {
    if (!isRecord(row) || typeof row.module_id !== "string" || snapshotById.has(row.module_id) ||
        typeof row.demonstrated !== "boolean" || typeof row.prerequisites_met !== "boolean" ||
        typeof row.mastered !== "boolean" || row.mastered !== (row.demonstrated && row.prerequisites_met)) return unavailable;
    snapshotById.set(row.module_id, row);
  }
  const entries: CurriculumMasteryEntry[] = [];
  for (const module of track.modules) {
    const id = module.lesson.id;
    const registered = catalogById.get(id);
    const result = snapshotById.get(id);
    if (!registered || !result || !isRecord(registered.rubric) ||
        Object.keys(registered.rubric).length !== module.criteria.length ||
        !module.criteria.every(c => Object.prototype.hasOwnProperty.call(registered.rubric, c.id) &&
          (registered.rubric as Record<string, unknown>)[c.id] === c.description) ||
        !Array.isArray(registered.prerequisites) || registered.prerequisites.length !== module.prerequisites.length ||
        !module.prerequisites.every(p => (registered.prerequisites as unknown[]).includes(p))) return unavailable;
    entries.push({ id, title: module.lesson.title, state: result.mastered === true ? "mastered" :
      result.prerequisites_met === false ? "prerequisites_pending" : "not_verified" });
  }
  return { kind: "ready", entries };
}
