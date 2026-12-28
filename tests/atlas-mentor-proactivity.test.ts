import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { MENTOR_STYLES, mentorStyleInstruction } from "../supabase/functions/_shared/atlas/mentorStyle.ts";
import { buildAtlasConversationInstructions, LOW_FRICTION_MENTOR_GUIDANCE, MENTOR_PROACTIVITY, STUDYFLOW_PROACTIVITY } from "../supabase/functions/_shared/atlas/mentorProactivity.ts";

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
test("low-friction mentorship guidance keeps definitions direct and makes questions intentional", () => {
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /friendly, playful build-with-you voice/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /one to three plain sentences/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /Do not answer that kind of question with a question/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /Ask at most one, offer choices/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /pick a sensible default without asking permission/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /10 to 15 minutes/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /give a hint first and ask no question/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /explicitly chooses it by asking to be challenged or tested/);
  assert.match(LOW_FRICTION_MENTOR_GUIDANCE, /no more than one question mark/);
  for (const level of ["guide", "lite", "smart", "pro"]) {
    const prompt = buildAtlasConversationInstructions(level, context, lesson, "mentorship", "");
    assert.equal(prompt.split(LOW_FRICTION_MENTOR_GUIDANCE).length, 2);
  }
});
test("synthetic low-friction reply review checks word and question-mark limits", () => {
  const cases = [
    {
      prompt: "what is python",
      reply: "Python is a language for telling computers what to do. For example, print(\"Hi\") makes the computer show Hi. Try it: run that one line in any Python playground for 10 minutes.",
      maxQuestions: 0,
      checks: (reply: string) => assert.match(reply, /Try it:/),
    },
    {
      prompt: "let's build a website today",
      reply: "Let’s build a one-page site with your name, one sentence, and a button. Start an index.html file, add those three bits, then open it in your browser. You can change the theme later; give the first version 15 minutes.",
      maxQuestions: 1,
      checks: (reply: string) => assert.match(reply, /Start an index\.html file/),
    },
    {
      prompt: "I'm stuck",
      reply: "Hint: shrink the problem until one piece can move. Make one button change its text when clicked, then build from there for 10 minutes.",
      maxQuestions: 0,
      checks: (reply: string) => assert.match(reply, /^Hint:/),
    },
    {
      prompt: "challenge me",
      reply: "Game on! Which tag makes the biggest page heading: h1, p, or img? Pick one, then spend 10 minutes making a tiny page with it.",
      maxQuestions: 1,
      checks: (reply: string) => assert.match(reply, /^Game on!/),
    },
  ];

  for (const { prompt, reply, maxQuestions, checks } of cases) {
    assert.ok(reply.trim().split(/\s+/).length < 80, `${prompt} should stay under about 80 words`);
    assert.ok((reply.match(/\?/g) ?? []).length <= maxQuestions, `${prompt} has too many question marks`);
    assert.doesNotMatch(reply, /\b(?:lesson plan|homework|assignment|exam)\b/i, `${prompt} uses classroom framing`);
    checks(reply);
  }
  for (const { prompt, reply } of cases.filter(({ prompt }) => prompt !== "challenge me")) {
    assert.ok((reply.match(/\?/g) ?? []).length <= 1, `${prompt} has more than one question mark outside challenge mode`);
  }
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
    assert.ok(p.endsWith("No current build navigation is open."));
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
