/** UI-only period labelling. Server-side entitlement and pilot checks remain authoritative. */
export function isMonthlyFreeAllowancePeriod(periodKey: string | null, userId: string | null | undefined): boolean {
  return Boolean(periodKey && userId && periodKey.startsWith(`atlas:${userId}:free:`));
}
