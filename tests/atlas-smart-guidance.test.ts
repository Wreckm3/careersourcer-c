import { test } from "node:test";
import assert from "node:assert/strict";
import { guidanceChoices, routes, budgets, devices, addChoice } from "../src/lib/atlas/smartGuidance.ts";
import { priceEvidence, pricingPages } from "../supabase/functions/_shared/atlas/toolPricing.ts";

test("project, upload, follow-up and ordinary prompts", () => {
  assert.equal(guidanceChoices("I want to make an animation", "", false), routes);
  assert.equal(guidanceChoices("", "", true), routes);
  assert.equal(guidanceChoices("", "What's your budget?", false), budgets);
  assert.deepEqual(guidanceChoices("What is gravity?", "", false), []);
});
test("choices preserve text, avoid duplicate questions and respect manual work", () => {
  const first = addChoice("Siege Wheel", "Hybrid");
  assert.equal(first, "Siege Wheel\nApproach: Hybrid");
  assert.equal(guidanceChoices(first, "", true), budgets);
  assert.equal(guidanceChoices(addChoice(first, "Free only"), "", true), devices);
  assert.equal(guidanceChoices(addChoice("Make a video", "Manual"), "", true), devices);
});
const turns = [{role:"user",content:"Create an animation https://example.org/private"}, {role:"user",content:"Approach: AI tools"}];
test("no external calls for restricted access, manual projects or unrelated work", async () => {
  let calls = 0;
  assert.equal(await priceEvidence(false, turns, async () => { calls++; return new Response(); }), "");
  assert.equal(calls,0);
  assert.deepEqual(pricingPages([{role:"user",content:"Create video\nApproach: Manual"}]),[]);
  assert.deepEqual(pricingPages([{role:"user",content:"What is animation?"}]),[]);
});
test("vendor checks never send learner URLs and tolerate unavailable pages", async () => {
  const calls: string[] = [];
  const data = await priceEvidence(true, turns, async (url, options) => {
    calls.push(String(url));
    assert.equal(options?.redirect, "error");
    if (calls.length !== 1) throw new Error("offline");
    return new Response("<script>$899</script><p>Starter $5 per month</p>", {headers:{"Content-Type":"text/html"}});
  });
  assert.equal(calls.length,3);
  assert.doesNotMatch(calls.join(), /example.org/);
  assert.match(data,/Starter \$5/);
  assert.doesNotMatch(data,/899/);
  assert.match(data,/unavailable/);
});
