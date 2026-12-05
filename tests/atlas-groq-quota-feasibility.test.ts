import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { encode, encodeChat } from "gpt-tokenizer/model/gpt-oss-120b";
import ts from "typescript";
import { groqChatInputTokenBound } from "../supabase/functions/_shared/atlas/provider.ts";
import { buildAtlasConversationInstructions, STUDYFLOW_PROACTIVITY } from "../supabase/functions/_shared/atlas/mentorProactivity.ts";
import { atlasStudyFlowStructuredOutput } from "../supabase/functions/_shared/atlas/studyflow.ts";

const bound = (instructions: string, structuredOutput?: ReturnType<typeof atlasStudyFlowStructuredOutput>) =>
  groqChatInputTokenBound({
    instructions,
    messages: [{ role: "user", content: "Explain my next lesson with a small example." }],
    structuredOutput,
  }, (messages) => encodeChat(messages).length, (schema) => encode(schema).length);

test("reported 2000 TPM cannot cover a synthetic strict roadmap with the actual prompt", () => {
  // Exercise the real server prompt without starting the Edge Function.
  const source = readFileSync(new URL("../supabase/functions/atlas/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("function studyFlowPrompt(");
  const end = source.indexOf("\nfunction studyFlowAssessmentPrompt(", start);
  assert.ok(start >= 0 && end > start);
  const js = ts.transpile(`${source.slice(start, end)}\nstudyFlowPrompt;`);
  const prompt = runInNewContext(js, { STUDYFLOW_PROACTIVITY }) as (context: unknown, operation: string, roadmap: unknown) => string;
  const input = bound(prompt({ selectedPath: "web-development", activeStudyFlow: null, recentEvidence: [] }, "generate", null), atlasStudyFlowStructuredOutput("generate"));
  // Reasoning is included within completion tokens; never add it twice.
  assert.ok(input + 700 > 2000, `synthetic roadmap reserved ${input + 700}`);
  console.log(`Synthetic strict roadmap: input ${input}, with 700 completion ${input + 700}`);
});

test("full conversation system instructions count against the reported limit", () => {
  const instructions = buildAtlasConversationInstructions("pro", {
    selectedPath: "web-development", currentGoal: "Learn semantic HTML", activeStudyFlow: null,
    completedSessionIds: [], recentEvidence: [],
  }, null, "mentorship", "Teach clearly, with practical examples.");
  const input = bound(instructions);
  console.log(`Synthetic mentorship input ${input}, with 700 completion ${input + 700}`);
  assert.ok(input > 256);
});
