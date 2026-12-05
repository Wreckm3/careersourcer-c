import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mayUseAtlasProvider } from "../supabase/functions/_shared/atlas/ageEligibility.ts";

test("Groq fails closed without an adult declaration, independently of entitlements", () => {
  for (const result of [null, {}, { status: "unknown" }, { status: "underage" }]) {
    assert.equal(mayUseAtlasProvider("groq", result), false);
  }
  assert.equal(mayUseAtlasProvider("groq", { status: "adult" }), true);
  assert.equal(mayUseAtlasProvider("openai", null), true);
});
