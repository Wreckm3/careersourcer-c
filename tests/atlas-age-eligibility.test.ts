import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  atlasAccountEligibilityError,
  atlasProviderEligibilityError,
  mayUseAtlasAccount,
  mayUseAtlasProvider,
} from "../supabase/functions/_shared/atlas/ageEligibility.ts";

test("Atlas account access fails closed until the declaration and guardian path are complete", () => {
  for (const result of [null, {}, { onboarding_status: "age_declaration_required" }, { onboarding_status: "minimum_age_not_met" }, { onboarding_status: "teen_guardian_consent_required" }]) {
    assert.equal(mayUseAtlasAccount(result), false);
  }
  assert.equal(mayUseAtlasAccount({ onboarding_status: "adult_eligible" }), true);
  assert.equal(mayUseAtlasAccount({ onboarding_status: "teen_eligible" }), true);
  assert.equal(atlasAccountEligibilityError({ onboarding_status: "teen_guardian_consent_required" }).code, "GUARDIAN_CONSENT_REQUIRED");
});

test("Groq fails closed without independently assured adult status", () => {
  for (const result of [null, {}, { status: "age_declaration_required" }, { status: "minor_provider_ineligible" }, { status: "independent_assurance_required" }]) {
    assert.equal(mayUseAtlasProvider("groq", result), false);
  }
  assert.equal(mayUseAtlasProvider("groq", { status: "eligible" }), true);
  assert.equal(mayUseAtlasProvider("openai", null), true);
  assert.equal(atlasProviderEligibilityError({ status: "independent_assurance_required" }).code, "INDEPENDENT_ADULT_ASSURANCE_REQUIRED");
});
