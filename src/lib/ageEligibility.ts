import type { Json } from "@/integrations/supabase/types";

export type AgeEligibilityStatus = "unknown" | "under_13" | "teen_13_17" | "adult";
export type AccountOnboardingStatus =
  | "age_declaration_required"
  | "minimum_age_not_met"
  | "teen_guardian_consent_required"
  | "teen_eligible"
  | "adult_eligible"
  | "additional_verification_required";

const ageStatuses: ReadonlySet<string> = new Set([
  "unknown",
  "under_13",
  "teen_13_17",
  "adult",
]);

const onboardingStatuses: ReadonlySet<string> = new Set([
  "age_declaration_required",
  "minimum_age_not_met",
  "teen_guardian_consent_required",
  "teen_eligible",
  "adult_eligible",
  "additional_verification_required",
]);

type EligibilityRecord = Record<string, Json | undefined>;

function asEligibilityRecord(value: Json): EligibilityRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as EligibilityRecord
    : null;
}

/** Reject malformed server data instead of treating it as an eligible account. */
export function parseAgeEligibility(value: Json): AgeEligibilityStatus | null {
  const record = asEligibilityRecord(value);
  const status = record?.status;
  return typeof status === "string" && ageStatuses.has(status) ? status as AgeEligibilityStatus : null;
}

/** Product onboarding has a separate, safer meaning from provider assurance. */
export function parseAccountOnboardingStatus(value: Json): AccountOnboardingStatus | null {
  const record = asEligibilityRecord(value);
  const status = record?.onboarding_status;
  return typeof status === "string" && onboardingStatuses.has(status)
    ? status as AccountOnboardingStatus
    : null;
}

export const AGE_ELIGIBILITY_UPDATED = "careersourcer:age-eligibility-updated";

export function shouldRequireAgeDeclaration(
  authLoading: boolean,
  userId: string | null,
  status: AccountOnboardingStatus | "loading" | "error",
  pathname: string,
): boolean {
  return !authLoading && !!userId && pathname !== "/auth/callback" && pathname !== "/reset-password" &&
    status !== "adult_eligible" && status !== "teen_eligible";
}

export type SignupAgePreflight = "eligible" | "under_13" | "invalid" | "unavailable";

/** A valid-looking local date is insufficient; the server checks both date and 13+ minimum. */
export async function preflightSignupAge(
  dateOfBirth: string,
  preflight: (date: string) => PromiseLike<{ data: Json | null; error: unknown }>,
): Promise<SignupAgePreflight> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return "invalid";
  try {
    const result = await preflight(dateOfBirth);
    if (result.error) return "unavailable";
    const record = result.data === null ? null : asEligibilityRecord(result.data);
    const status = record?.status;
    return status === "eligible" || status === "under_13" || status === "invalid"
      ? status
      : "unavailable";
  } catch {
    return "unavailable";
  }
}
