type EligibilityRecord = Record<string, unknown>;

function record(value: unknown): EligibilityRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as EligibilityRecord
    : null;
}

/** Atlas itself is unavailable until the product age/guardian gate is satisfied. */
export function mayUseAtlasAccount(ageResult: unknown): boolean {
  const onboarding = record(ageResult)?.onboarding_status;
  return onboarding === "adult_eligible" || onboarding === "teen_eligible";
}

/** Visual uploads are open across eligible adult tiers while youth-media privacy review remains outstanding. */
export function mayUseAtlasVisionAccount(ageResult: unknown): boolean {
  return record(ageResult)?.onboarding_status === "adult_eligible";
}

/** Groq additionally requires an independently assured adult status. */
export function mayUseAtlasProvider(provider: string, providerEligibility: unknown): boolean {
  if (provider !== "groq") return true;
  return record(providerEligibility)?.status === "eligible";
}

export function atlasAccountEligibilityError(ageResult: unknown): { code: string; error: string } {
  switch (record(ageResult)?.onboarding_status) {
    case "age_declaration_required":
      return { code: "AGE_DECLARATION_REQUIRED", error: "Confirm your date of birth before using Atlas." };
    case "minimum_age_not_met":
      return { code: "MINIMUM_AGE_REQUIRED", error: "Atlas is available only after the 13+ minimum and applicable age-safety requirements are met." };
    case "teen_guardian_consent_required":
      return { code: "GUARDIAN_CONSENT_REQUIRED", error: "A verified parent or guardian consent is required before Atlas is available to a learner aged 13–17." };
    case "additional_verification_required":
      return { code: "AGE_ASSURANCE_REVIEW_REQUIRED", error: "Atlas is unavailable while an age-assurance uncertainty is being resolved." };
    default:
      return { code: "AGE_ELIGIBILITY_UNAVAILABLE", error: "Atlas could not confirm age eligibility. Please try again later." };
  }
}

export function atlasProviderEligibilityError(providerEligibility: unknown): { code: string; error: string } {
  switch (record(providerEligibility)?.status) {
    case "age_declaration_required":
      return { code: "AGE_DECLARATION_REQUIRED", error: "Confirm your date of birth before using this AI provider." };
    case "minimum_age_not_met":
      return { code: "MINIMUM_AGE_REQUIRED", error: "This AI provider is unavailable until the 13+ minimum and applicable age-safety requirements are met." };
    case "minor_provider_ineligible":
      return { code: "ADULT_PROVIDER_REQUIRED", error: "This AI provider is available only to independently assured adults. Your account can continue only through its age-appropriate path." };
    case "additional_verification_required":
      return { code: "AGE_ASSURANCE_REVIEW_REQUIRED", error: "We need to resolve an age-assurance uncertainty before this AI provider can be used." };
    case "independent_assurance_required":
      return { code: "INDEPENDENT_ADULT_ASSURANCE_REQUIRED", error: "This AI provider requires current independent adult age assurance. A Google sign-in or date declaration alone is not enough." };
    default:
      return { code: "PROVIDER_ELIGIBILITY_UNAVAILABLE", error: "This AI provider could not confirm eligibility. Please try again later." };
  }
}
