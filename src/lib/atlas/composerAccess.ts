/** Keep a verified same-account composer mounted during a transient access check.
 * This is a display decision only; every submit still requires current authorization. */
export type AtlasComposerMode = "loading" | "rechecking" | "locked" | "ready";

export function atlasComposerMode(
  userId: string | null,
  verifiedComposerAccount: string | null,
  checking: boolean,
  allowed: boolean,
): AtlasComposerMode {
  if (!userId) return "locked";
  if (checking) return verifiedComposerAccount === userId ? "rechecking" : "loading";
  return allowed ? "ready" : "locked";
}
