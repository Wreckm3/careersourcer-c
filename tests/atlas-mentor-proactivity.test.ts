import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { MENTOR_STYLES, mentorStyleInstruction } from "../supabase/functions/_shared/atlas/mentorStyle.ts";
import { buildAtlasConversationInstructions, MENTOR_PROACTIVITY, STUDYFLOW_PROACTIVITY } from "../supabase/functions/_shared/atlas/mentorProactivity.ts";

const context = { selectedPath: "graphic-design", budgetConstraint: "KSh 0", equipment: ["phone"] };
const lesson = { lessonId: "design-1" };

test("all five delivery styles and four levels include the same proactive guidance exactly once", () => {
  for (const style of MENTOR_STYLES) for (const level of ["guide", "lite", "smart", "pro"]) {
    const delivery = mentorStyleInstruction(style);
    const prompt = buildAtlasConversationInstructions(level, context, lesson, "mentorship", delivery);
    assert.equal(prompt.split(MENTOR_PROACTIVITY).length, 2);
    if (delivery) assert.ok(prompt.startsWith(delivery + "\n\n"));
    assert.ok(prompt.indexOf(MENTOR_PROACTIVITY) < prompt.indexOf("Verified learner context:"));
  }
});
test("paid tool advice prioritizes existing and free tools and compares material constraints", () => {
  assert.match(MENTOR_PROACTIVITY, /free options and tools or access the learner already has/);
  assert.match(MENTOR_PROACTIVITY, /equipment, connectivity, licensing and budget/);
  assert.match(MENTOR_PROACTIVITY, /Do not assume access, affordability, availability or current pricing/);
});
test("proactivity is material, concise and does not authorize invented facts or spending", () => {
  assert.match(MENTOR_PROACTIVITY, /even if they did not ask/);
  assert.match(MENTOR_PROACTIVITY, /If a material fact is uncertain, say so/);
  assert.match(MENTOR_PROACTIVITY, /without pressure or unsolicited spending/);
  assert.match(MENTOR_PROACTIVITY, /Answer the actual question first/);
  assert.match(MENTOR_PROACTIVITY, /do not force extras into every reply/);
});
test("existing evidence, factual boundaries, context, and response limits remain", () => {
  for (const [level, words] of [["guide",110],["lite",150],["smart",220],["pro",320]] as const) {
    const p = buildAtlasConversationInstructions(level, context, lesson, "mentorship", "");
    assert.ok(p.includes(`Keep under ${words} words`));
    assert.match(p, /never claim a skill is demonstrated without completed-work evidence/);
    assert.match(p, /Never invent curriculum, tutorial links, resources, prices, progress, current facts, or web results/);
    assert.ok(p.includes(JSON.stringify(context)) && p.includes(JSON.stringify(lesson)));
  }
});
test("unrelated feature prompts get no new mentoring guidance or delivery style", () => {
  for (const feature of ["memory", "video_analysis", "learning_continuity", "research", "opportunities", "team_intelligence", "atlas_studio"]) {
    const p = buildAtlasConversationInstructions("smart", context, null, feature, mentorStyleInstruction("ruthless"));
    assert.ok(!p.includes(MENTOR_PROACTIVITY));
    assert.ok(!p.includes("Delivery preference only:"));
    assert.ok(p.endsWith("No current lesson is open."));
  }
});
test("StudyFlow planning considers affordable resources without changing schema or evidence standards", () => {
  assert.match(STUDYFLOW_PROACTIVITY, /existing and free options before paid ones/);
  assert.match(STUDYFLOW_PROACTIVITY, /do not assume access, current prices or verified availability/);
  assert.match(STUDYFLOW_PROACTIVITY, /existing JSON schema and evidence requirements/);
});
test("edge routing wires guidance to conversation and planning, not assessment or team prompts", () => {
  const source = readFileSync(new URL("../supabase/functions/atlas/index.ts", import.meta.url), "utf8");
  const planning = source.slice(source.indexOf("function studyFlowPrompt("), source.indexOf("function studyFlowAssessmentPrompt("));
  const assessment = source.slice(source.indexOf("function studyFlowAssessmentPrompt("), source.indexOf("function teamTaskPrompt("));
  const team = source.slice(source.indexOf("function teamTaskPrompt("), source.indexOf("function logProviderFailure("));
  assert.ok(planning.includes("STUDYFLOW_PROACTIVITY,"));
  assert.ok(!assessment.includes("PROACTIVITY") && !team.includes("PROACTIVITY"));
  assert.ok(source.includes("buildAtlasConversationInstructions(entitlements.atlasLevel, studyContext, trustedLessonContext, parsed.data.feature, mentorStyleInstruction(parsed.data.mentorStyle), parsed.data.experienceV1 === true)"));
  assert.ok(source.includes('operation === "assess" && assessmentTarget'));
});
