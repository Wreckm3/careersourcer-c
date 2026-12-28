import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { buildAtlasConversationInstructions, ATLAS_EXPERIENCE_V1_GUIDANCE, EXPLICIT_CHALLENGE_QUIZ_GUIDANCE } from "../supabase/functions/_shared/atlas/mentorProactivity.ts";
import { limitAtlasRequestMessages } from "../src/lib/atlas/conversationHistory.ts";
const read = (path: string) => readFileSync(path, "utf8");
test("activity prompt is opt-in and mentorship-only", () => {
  for (const level of ["guide", "lite", "smart", "pro"]) {
    const old = buildAtlasConversationInstructions(level, {}, null, "mentorship", "");
    const fresh = buildAtlasConversationInstructions(level, {}, null, "mentorship", "", true);
    assert.equal(fresh.replace(ATLAS_EXPERIENCE_V1_GUIDANCE+"\n\n", "").replace(EXPLICIT_CHALLENGE_QUIZ_GUIDANCE+"\n\n", ""), old);
    assert.equal(fresh.split(ATLAS_EXPERIENCE_V1_GUIDANCE).length, 2);
    assert.equal(fresh.split(EXPLICIT_CHALLENGE_QUIZ_GUIDANCE).length, 2);
    assert.ok(fresh.indexOf(ATLAS_EXPERIENCE_V1_GUIDANCE) > fresh.indexOf("Every answer ends with"));
    assert.ok(fresh.indexOf(EXPLICIT_CHALLENGE_QUIZ_GUIDANCE) > fresh.indexOf(ATLAS_EXPERIENCE_V1_GUIDANCE));
    assert.match(ATLAS_EXPERIENCE_V1_GUIDANCE, /next action and time estimate must end the readable prose/);
    assert.match(ATLAS_EXPERIENCE_V1_GUIDANCE, /automatically, even if the learner did not ask/);
    assert.match(ATLAS_EXPERIENCE_V1_GUIDANCE, /mindmap for skill relationships/);
    assert.match(EXPLICIT_CHALLENGE_QUIZ_GUIDANCE, /explicitly asks to be challenged or tested/);
    assert.match(ATLAS_EXPERIENCE_V1_GUIDANCE, /Respect plain-text requests/);
    assert.doesNotMatch(buildAtlasConversationInstructions(level, {}, null, "team", "", true), /atlas-experience/);
    assert.ok(!buildAtlasConversationInstructions(level, {}, null, "team", "", true).includes(EXPLICIT_CHALLENGE_QUIZ_GUIDANCE));
  }
});
test("assistant card history stays readable and bounded; user messages remain unchanged", () => {
  const raw = "Explanation.\n\n```atlas-experience\n"+JSON.stringify({v:1,type:"quiz",question:"2+2?",options:["4","5"],correctIndex:0,explanation:"Add."})+"\n```";
  const messages = [{role:"assistant" as const,content:raw},{role:"user" as const,content:raw}];
  const result = limitAtlasRequestMessages(messages);
  assert.match(result[0].content,/Answer: 4/); assert.doesNotMatch(result[0].content,/atlas-experience/);
  assert.equal(result[1],messages[1]); assert.equal(messages[0].content,raw);
  assert.equal(limitAtlasRequestMessages([{role:"assistant",content:"a".repeat(2000)+raw}])[0].content.length,2000);
});
test("personal opt-in preserves team/StudyFlow restriction and metered provider path", () => {
  const handler = read("supabase/functions/atlas/index.ts");
  assert.match(handler,/experienceV1: z.literal\(true\).optional\(\)/);
  assert.match(handler,/request\.experienceV1 && \(request\.feature !== "mentorship" \|\| request\.teamTaskId \|\| request\.teamProjectMessageId \|\| request\.studyFlowOperation/);
  assert.match(handler,/max_output_tokens: route.maxOutputTokens/);
  assert.match(handler,/checkAtlasLunaInput\(provider.apiKey, providerBody, ceiling\)/);
  assert.match(handler,/reserveRequest\(preflight.inputTokenBound\)/);
});
test("card renderer is local; suggestions only prepare a reviewed draft", () => {
  const source = read("src/components/atlas/AtlasExperienceCard.tsx");
  assert.doesNotMatch(source,/fetch\(|supabase|dangerouslySetInnerHTML|eval\(|new Function|localStorage|onSubmit/);
  assert.match(source,/disabled=\{!canPreparePrompt\}/);
  assert.match(source,/onPreparePrompt\(option.prompt\)/);
  const conversation = read("src/components/atlas/AtlasConversation.tsx");
  assert.match(conversation,/canPreparePrompt=\{!streaming && !draft.trim\(\) && !files.length && !fileBusy && !visual\}/);
  assert.match(conversation,/splitAtlasExperience\(message.content, streaming && index === messages.length - 1\)/);
  assert.match(read("src/index.css"),/prefers-reduced-motion: reduce/);
});
