import assert from "node:assert/strict";
import { test } from "node:test";
import { paymentCollectionEnabled } from "../src/config/payments";
import { paymentCollectionEnabled as serverPaymentCollectionEnabled } from "../supabase/functions/_shared/payments/collection";
import { isMonthlyFreeAllowancePeriod } from "../src/lib/atlas/freemium";
import { PLANS } from "../src/lib/tiers";

test("Explorer accurately describes the recurring free allowance", () => {
  assert.equal(PLANS.free.priceKes, 0);
  assert.ok(PLANS.free.features.includes("100 Atlas credits each UTC month when free access is open"));
  assert.ok(PLANS.free.features.some((feature) => feature.includes("pilot and age-eligibility safeguards")));
});

test("only the authenticated account's monthly free period receives the free label", () => {
  const userId = "de000000-0000-4000-8000-000000000098";
  assert.equal(isMonthlyFreeAllowancePeriod(`atlas:${userId}:free:2026-12`, userId), true);
  assert.equal(isMonthlyFreeAllowancePeriod(`atlas:${userId}:trial`, userId), false);
  assert.equal(isMonthlyFreeAllowancePeriod(`atlas:another-account:free:2026-12`, userId), false);
  assert.equal(isMonthlyFreeAllowancePeriod(null, userId), false);
});

test("payment collection remains hard-disabled for Freemium V1", () => {
  assert.equal(paymentCollectionEnabled, false);
  assert.equal(serverPaymentCollectionEnabled, false);
});
