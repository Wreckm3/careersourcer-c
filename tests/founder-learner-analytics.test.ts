import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import {
  isFounderAnalyticsAllowed,
  parseFounderAnalyticsSnapshot,
} from "../src/lib/atlas/founderAnalytics";

const validSnapshot = {
  captured_at: "2026-12-14T22:07:36.000Z",
  registered_learners: 1,
  new_learners_7d: 1,
  learning_signal_7d: 1,
  atlas_learners_7d: 1,
  completed_sessions: 2,
  learners_with_completion: 1,
  active_beta: 0,
  active_paid: 1,
  beta_with_active_paid: 0,
  teams: 1,
  projects: 1,
  paths: [{ path: "technology", learners: 1 }],
  learners: [{
    id: "learner-id",
    learner: "Learner One",
    selected_path: "technology",
    sessions: 2,
    streak: 3,
    atlas_requests: 4,
    assessments: 5,
    last_learning_signal: "2026-12-14T22:07:36.000Z",
    beta_active: false,
    trial_expires_at: null,
    tier: "builder",
    paid_active: true,
  }],
};

describe("Founder learner analytics", () => {
  it("shows the profile entry point only for a literal successful authorization", () => {
    assert.equal(isFounderAnalyticsAllowed(true, null), true);
    for (const result of [false, "true", 1, null, undefined]) {
      assert.equal(isFounderAnalyticsAllowed(result, null), false);
    }
    assert.equal(isFounderAnalyticsAllowed(true, new Error("denied")), false);
  });

  it("accepts the complete server snapshot shape", () => {
    assert.deepEqual(parseFounderAnalyticsSnapshot(validSnapshot), validSnapshot);
  });

  it("fails closed on malformed analytics data", () => {
    const malformed = [
      null,
      {},
      { ...validSnapshot, captured_at: "not-a-date" },
      { ...validSnapshot, registered_learners: -1 },
      { ...validSnapshot, paths: [{ path: "technology", learners: "1" }] },
      { ...validSnapshot, learners: [{ ...validSnapshot.learners[0], paid_active: "true" }] },
      { ...validSnapshot, learners: [{ ...validSnapshot.learners[0], last_learning_signal: "not-a-date" }] },
    ];
    for (const snapshot of malformed) assert.throws(() => parseFounderAnalyticsSnapshot(snapshot));
  });

  it("wires the profile entry point and protected dashboard together", () => {
    const profile = readFileSync(resolve("src/pages/Profile.tsx"), "utf8");
    const dashboard = readFileSync(resolve("src/components/atlas/FounderLearnerAnalytics.tsx"), "utf8");
    const founderControl = readFileSync(resolve("src/pages/AtlasFounderControl.tsx"), "utf8");

    assert.match(profile, /<FounderDashboardButton\s*\/>/);
    assert.match(dashboard, /isFounderAnalyticsAllowed\(data, error\)/);
    assert.match(dashboard, /if \(!allowed\) return null/);
    assert.match(founderControl, /!loading && snapshot/);
    assert.match(founderControl, /<FounderLearnerAnalytics\s*\/>/);
  });

  it("keeps the analytics surface usable on narrow screens", () => {
    const dashboard = readFileSync(resolve("src/components/atlas/FounderLearnerAnalytics.tsx"), "utf8");

    assert.match(dashboard, /grid grid-cols-2 gap-3 lg:grid-cols-4/);
    assert.match(dashboard, /overflow-x-auto rounded-lg border/);
    assert.match(dashboard, /min-w-\[920px\]/);
    assert.match(dashboard, /flex flex-wrap items-center justify-between gap-2 text-sm/);
  });
});
