import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyStkInitiation } from "../supabase/functions/_shared/mpesa/initiation.ts";
const accepted = { ResponseCode: "0", CheckoutRequestID: "fixture-checkout", MerchantRequestID: "fixture-merchant" };
test("acceptance requires HTTP success and both provider identifiers", () => {
  assert.equal(classifyStkInitiation(true, accepted).outcome, "accepted");
  assert.equal(classifyStkInitiation(false, accepted).outcome, "uncertain");
  assert.equal(classifyStkInitiation(true, { ...accepted, MerchantRequestID: "" }).outcome, "uncertain");
  assert.equal(classifyStkInitiation(true, { ...accepted, CheckoutRequestID: undefined }).outcome, "uncertain");
});
test("only an explicit rejection without provider references is definitive", () => {
  assert.equal(classifyStkInitiation(true, { ResponseCode: "1" }).outcome, "rejected");
  assert.equal(classifyStkInitiation(false, { ResponseCode: "1" }).outcome, "uncertain");
  assert.equal(classifyStkInitiation(true, { ...accepted, ResponseCode: "1" }).outcome, "uncertain");
});
test("malformed and ambiguous responses remain uncertain", () => {
  for (const value of [null, [], {}, "bad response", { ResponseCode: 1 }, { ResponseCode: "" }, { ResponseCode: "00" }, { ResponseCode: "0" }]) {
    assert.equal(classifyStkInitiation(true, value).outcome, "uncertain");
  }
});
test("preserves available identifiers for reconciliation", () => {
  assert.deepEqual(classifyStkInitiation(false, accepted), { outcome: "uncertain", checkoutRequestId: "fixture-checkout", merchantRequestId: "fixture-merchant" });
});
