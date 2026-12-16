export type FounderAnalyticsLearner = {
  id: string;
  learner: string;
  selected_path: string | null;
  sessions: number;
  streak: number;
  atlas_requests: number;
  assessments: number;
  last_learning_signal: string | null;
  beta_active: boolean;
  trial_expires_at: string | null;
  tier: string;
  paid_active: boolean;
};

export type FounderAnalyticsSnapshot = {
  captured_at: string;
  registered_learners: number;
  new_learners_7d: number;
  learning_signal_7d: number;
  atlas_learners_7d: number;
  completed_sessions: number;
  learners_with_completion: number;
  active_beta: number;
  active_paid: number;
  beta_with_active_paid: number;
  teams: number;
  projects: number;
  paths: { path: string; learners: number }[];
  learners: FounderAnalyticsLearner[];
};

const metricKeys = [
  "registered_learners",
  "new_learners_7d",
  "learning_signal_7d",
  "atlas_learners_7d",
  "completed_sessions",
  "learners_with_completion",
  "active_beta",
  "active_paid",
  "beta_with_active_paid",
  "teams",
  "projects",
] as const;

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value >= 0;

const isTimestamp = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && Number.isFinite(Date.parse(value));

const isNullableTimestamp = (value: unknown): value is string | null =>
  value === null || isTimestamp(value);

const isLearner = (value: unknown): value is FounderAnalyticsLearner => {
  if (!value || typeof value !== "object") return false;
  const learner = value as Record<string, unknown>;
  return typeof learner.id === "string"
    && learner.id.length > 0
    && typeof learner.learner === "string"
    && learner.learner.length > 0
    && (learner.selected_path === null || typeof learner.selected_path === "string")
    && isCount(learner.sessions)
    && isCount(learner.streak)
    && isCount(learner.atlas_requests)
    && isCount(learner.assessments)
    && isNullableTimestamp(learner.last_learning_signal)
    && typeof learner.beta_active === "boolean"
    && isNullableTimestamp(learner.trial_expires_at)
    && typeof learner.tier === "string"
    && learner.tier.length > 0
    && typeof learner.paid_active === "boolean";
};

const isPath = (value: unknown): value is FounderAnalyticsSnapshot["paths"][number] => {
  if (!value || typeof value !== "object") return false;
  const path = value as Record<string, unknown>;
  return typeof path.path === "string" && path.path.length > 0 && isCount(path.learners);
};

function isFounderAnalyticsSnapshot(value: unknown): value is FounderAnalyticsSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Record<string, unknown>;
  return isTimestamp(snapshot.captured_at)
    && metricKeys.every((key) => isCount(snapshot[key]))
    && Array.isArray(snapshot.paths)
    && snapshot.paths.every(isPath)
    && Array.isArray(snapshot.learners)
    && snapshot.learners.every(isLearner);
}

/** Reject malformed server data before it can reach the founder-only UI. */
export function parseFounderAnalyticsSnapshot(value: unknown): FounderAnalyticsSnapshot {
  if (!isFounderAnalyticsSnapshot(value)) {
    throw new Error("Invalid founder analytics snapshot");
  }
  return value;
}

/** Keep the profile entry point hidden unless the RPC returns a literal true. */
export function isFounderAnalyticsAllowed(data: unknown, error: unknown): boolean {
  return error === null || error === undefined ? data === true : false;
}
