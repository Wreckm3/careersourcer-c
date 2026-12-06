import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  parseAccountOnboardingStatus,
  parseAgeEligibility,
  preflightSignupAge,
  shouldRequireAgeDeclaration,
} from "../src/lib/ageEligibility";

test("signup preflight uses the server, enforces 13+, and fails closed when unavailable", async () => {
  let calls = 0;
  const preflight = async (value: string) => {
    calls++;
    return { data: { status: value === "2000-02-29" ? "eligible" : "under_13" }, error: null };
  };
  assert.equal(await preflightSignupAge("", preflight), "invalid");
  assert.equal(calls, 0);
  assert.equal(await preflightSignupAge("2000-02-29", preflight), "eligible");
  assert.equal(await preflightSignupAge("2018-01-01", preflight), "under_13");
  assert.equal(await preflightSignupAge("2000-02-29", async () => ({ data: null, error: new Error("offline") })), "unavailable");
  assert.equal(await preflightSignupAge("2000-02-29", async () => { throw new Error("offline"); }), "unavailable");
});

test("onboarding blocks unknown, under-13, and unconsented teen accounts while callback and recovery can complete", () => {
  assert.equal(shouldRequireAgeDeclaration(false, "user", "age_declaration_required", "/paths"), true);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "error", "/paths"), true);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "age_declaration_required", "/auth/callback"), false);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "age_declaration_required", "/reset-password"), false);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "minimum_age_not_met", "/paths"), true);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "teen_guardian_consent_required", "/paths"), true);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "teen_eligible", "/paths"), false);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "adult_eligible", "/atlas"), false);
  assert.equal(shouldRequireAgeDeclaration(false, null, "loading", "/paths"), false);
});

test("malformed eligibility responses do not become eligible", () => {
  assert.equal(parseAgeEligibility({ status: "adult" }), "adult");
  assert.equal(parseAgeEligibility({ status: "teen_13_17" }), "teen_13_17");
  assert.equal(parseAgeEligibility({ status: "under_13" }), "under_13");
  assert.equal(parseAgeEligibility({ status: "unknown" }), "unknown");
  assert.equal(parseAccountOnboardingStatus({ onboarding_status: "adult_eligible" }), "adult_eligible");
  assert.equal(parseAccountOnboardingStatus({ onboarding_status: "teen_guardian_consent_required" }), "teen_guardian_consent_required");
  assert.equal(parseAgeEligibility({ status: "verified" }), null);
  assert.equal(parseAccountOnboardingStatus({ onboarding_status: "eligible" }), null);
  assert.equal(parseAgeEligibility(null), null);
  assert.equal(parseAgeEligibility([]), null);
});
