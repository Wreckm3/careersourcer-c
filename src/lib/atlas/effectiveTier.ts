import type { Tier } from "../tiers";

/**
 * A request identity binds an asynchronous founder check to one authenticated
 * user/session/subscription snapshot. It prevents a result for a previous
 * account or session from changing the next account's Atlas UI.
 */
export interface AtlasEntitlementRequest {
  userId: string;
  session: object;
  subscriptionTier: Tier;
  revision: number;
}

export interface AtlasEntitlementResolution {
  request: AtlasEntitlementRequest;
  tier: Tier;
  isFounder: boolean;
  isBetaTester: boolean;
  betaExpiresAt: string | null;
}

/** Only a successful RPC response with a literal boolean true grants Pro. */
export function isVerifiedAtlasFounder(value: unknown, rpcError: unknown = null): boolean {
  return (rpcError === null || rpcError === undefined) && value === true;
}

export interface AtlasBetaEntitlement {
  active: boolean;
  expires_at: string;
}

export function getVerifiedAtlasBetaEntitlement(
  value: unknown,
  rpcError: unknown = null,
  now = new Date(),
): AtlasBetaEntitlement | null {
  if (rpcError !== null && rpcError !== undefined || !value || typeof value !== "object") return null;
  const entitlement = value as Record<string, unknown>;
  if (entitlement.active !== true || typeof entitlement.expires_at !== "string") return null;
  const expiry = new Date(entitlement.expires_at);
  if (Number.isNaN(expiry.getTime()) || expiry <= now) return null;
  return { active: true, expires_at: entitlement.expires_at };
}

/**
 * Founder and beta access are Atlas-scoped and require successful server
 * verification. Failures preserve the already-resolved subscription tier.
 */
export function resolveAtlasEffectiveTier(
  subscriptionTier: Tier,
  founderEntitlement: unknown,
  founderRpcError: unknown = null,
  betaEntitlement: unknown = null,
  betaRpcError: unknown = null,
  now = new Date(),
): Tier {
  return isVerifiedAtlasFounder(founderEntitlement, founderRpcError)
    || getVerifiedAtlasBetaEntitlement(betaEntitlement, betaRpcError, now)
    ? "elite"
    : subscriptionTier;
}

export function isCurrentAtlasEntitlementRequest(
  resolution: AtlasEntitlementResolution | null,
  request: AtlasEntitlementRequest | null,
): boolean {
  return Boolean(
    resolution &&
      request &&
      resolution.request.userId === request.userId &&
      resolution.request.session === request.session &&
      resolution.request.subscriptionTier === request.subscriptionTier &&
      resolution.request.revision === request.revision,
  );
}
