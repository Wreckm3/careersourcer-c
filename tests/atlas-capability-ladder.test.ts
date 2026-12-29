import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { capabilityLadderInstruction } from "../supabase/functions/_shared/atlas/capabilityLadder";
import {
  authorizeAtlasFeature,
  getAtlasFeatureMinimumTier,
  resolveAtlasEntitlements,
} from "../supabase/functions/_shared/atlas/entitlements";
import { getAtlasSubscriptionCapabilities } from "../src/lib/atlas/subscriptionCapabilities";

describe("Atlas capability ladder", () => {
  const levels = ["guide", "lite", "smart", "pro"] as const;

  it("gives every level the same honesty rules", () => {
    for (const level of levels) {
      const text = capabilityLadderInstruction(level);
      assert.match(text, /Always tell the learner when something essential is needed/);
      assert.match(text, /never give a weaker answer on purpose/);
      assert.match(text, /never restart or re-ask what you already know/);
      assert.match(text, /every branch/);
    }
  });

  it("gives each level its own depth rule", () => {
    assert.match(capabilityLadderInstruction("guide"), /Level guide:/);
    assert.match(capabilityLadderInstruction("lite"), /Level lite:.*step by step/);
    assert.match(capabilityLadderInstruction("smart"), /Level smart:.*worked example/);
    const pro = capabilityLadderInstruction("pro");
    assert.match(pro, /Level pro:.*fastest responsible route/);
    assert.match(pro, /existing or free fallback/);
  });

  it("falls back to the guide level for an unknown level", () => {
    assert.equal(capabilityLadderInstruction("unknown"), capabilityLadderInstruction("guide"));
  });

  it("is added for mentorship requests only, in the Atlas function", () => {
    const source = readFileSync("supabase/functions/atlas/index.ts", "utf8");
    assert.match(source, /import \{ capabilityLadderInstruction \}/);
    assert.match(
      source,
      /parsed\.data\.feature === "mentorship" \? capabilityLadderInstruction\(entitlements\.atlasLevel\)/,
    );
  });
});

describe("Free tier keeps Atlas memory", () => {
  it("makes memory a free-tier feature on the server", () => {
    assert.equal(getAtlasFeatureMinimumTier("memory"), "free");
    const free = resolveAtlasEntitlements(null);
    assert.equal(free.tier, "free");
    assert.equal(free.canPersistMemory, true);
    assert.deepEqual(authorizeAtlasFeature(free, "memory"), { allowed: true, upgrade: false, message: "" });
  });

  it("does not unlock any other paid feature for free learners", () => {
    const free = resolveAtlasEntitlements(null);
    assert.equal(authorizeAtlasFeature(free, "research").upgrade, true);
    assert.equal(authorizeAtlasFeature(free, "video_analysis").upgrade, true);
    assert.equal(getAtlasFeatureMinimumTier("research"), "elite");
  });

  it("keeps paid tiers on at least the same memory entitlement after an upgrade or downgrade", () => {
    for (const tier of ["builder", "professional", "elite"]) {
      assert.equal(resolveAtlasEntitlements({ tier, status: "active" }).canPersistMemory, true);
    }
    const expired = resolveAtlasEntitlements({ tier: "elite", status: "active", current_period_end: "2020-01-01T00:00:00.000Z" });
    assert.equal(expired.tier, "free");
    assert.equal(expired.canPersistMemory, true);
  });

  it("lets the free client store project memory but not roadmaps or milestones", () => {
    const free = getAtlasSubscriptionCapabilities("free");
    assert.equal(free.canPersistProjectMemory, true);
    assert.equal(free.canPersistRoadmaps, false);
    assert.equal(free.canTrackMilestones, false);
  });
});
