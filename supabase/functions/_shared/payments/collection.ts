/**
 * Freemium V1 does not collect new payments. This is deliberately a source
 * constant, rather than an environment flag: changing it requires a reviewed
 * code change and compatible server-side safeguards.
 *
 * Existing webhook fulfillment and subscription records are intentionally not
 * gated here, so previously verified paid entitlements continue to work.
 */
export const paymentCollectionEnabled = false;
