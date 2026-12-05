/** A self-declared adult status is required for Groq, regardless of tier. */
export function mayUseAtlasProvider(provider: string, ageResult: unknown): boolean {
  if (provider !== "groq") return true;
  if (!ageResult || typeof ageResult !== "object" || Array.isArray(ageResult)) return false;
  return (ageResult as Record<string, unknown>).status === "adult";
}
