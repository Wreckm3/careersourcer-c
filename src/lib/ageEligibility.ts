import type { Json } from "@/integrations/supabase/types";

export type AgeEligibilityStatus = "unknown" | "underage" | "adult";

/** Reject malformed server data instead of treating it as an eligible account. */
export function parseAgeEligibility(value: Json): AgeEligibilityStatus | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const status = value.status;
  return status === "unknown" || status === "underage" || status === "adult" ? status : null;
}

export const AGE_ELIGIBILITY_UPDATED = "careersourcer:age-eligibility-updated";

export function shouldRequireAgeDeclaration(authLoading: boolean, userId: string | null, status: AgeEligibilityStatus | "loading" | "error", pathname: string): boolean {
  return !authLoading && !!userId && pathname !== "/auth/callback" && pathname !== "/reset-password" &&
    (status === "loading" || status === "unknown" || status === "error");
}

/** A valid-looking local date is insufficient; the server checks its current date. */
export async function validateSignupDate(
  dateOfBirth: string,
  validate: (date: string) => PromiseLike<{ data: boolean | null; error: unknown }>,
): Promise<"valid" | "invalid" | "unavailable"> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return "invalid";
  try {
    const result = await validate(dateOfBirth);
    if (result.error) return "unavailable";
    return result.data === true ? "valid" : result.data === false ? "invalid" : "unavailable";
  } catch {
    return "unavailable";
  }
}
