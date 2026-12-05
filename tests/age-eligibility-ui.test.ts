import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseAgeEligibility, shouldRequireAgeDeclaration, validateSignupDate } from "../src/lib/ageEligibility";

test("signup validation uses the server and fails closed when unavailable", async () => {
  let calls = 0;
  const validate = async (value: string) => { calls++; return { data: value === "2000-02-29", error: null }; };
  assert.equal(await validateSignupDate("", validate), "invalid");
  assert.equal(calls, 0);
  assert.equal(await validateSignupDate("2000-02-29", validate), "valid");
  assert.equal(await validateSignupDate("2099-01-01", validate), "invalid");
  assert.equal(await validateSignupDate("2000-02-29", async () => ({ data: null, error: new Error("offline") })), "unavailable");
  assert.equal(await validateSignupDate("2000-02-29", async () => { throw new Error("offline"); }), "unavailable");
});

test("unknown accounts must declare while OAuth callback and password recovery can complete", () => {
  assert.equal(shouldRequireAgeDeclaration(false, "user", "unknown", "/paths"), true);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "error", "/paths"), true);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "unknown", "/auth/callback"), false);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "unknown", "/reset-password"), false);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "underage", "/paths"), false);
  assert.equal(shouldRequireAgeDeclaration(false, "user", "adult", "/atlas"), false);
  assert.equal(shouldRequireAgeDeclaration(false, null, "loading", "/paths"), false);
});

test("malformed eligibility responses do not become eligible", () => {
  assert.equal(parseAgeEligibility({ status: "adult" }), "adult");
  assert.equal(parseAgeEligibility({ status: "underage" }), "underage");
  assert.equal(parseAgeEligibility({ status: "unknown" }), "unknown");
  assert.equal(parseAgeEligibility({ status: "verified" }), null);
  assert.equal(parseAgeEligibility(null), null);
  assert.equal(parseAgeEligibility([]), null);
});
