import { strict as assert } from "node:assert";
import { test } from "node:test";
import { encode, encodeChat } from "gpt-tokenizer/model/gpt-oss-120b";
import { groqChatInputTokenBound } from "../supabase/functions/_shared/atlas/provider.ts";

test("GPT-OSS preflight counts Harmony chat serialization and strict schema tokens", () => {
  const messages = [
    { role: "user" as const, content: "Earlier lesson question" },
    { role: "assistant" as const, content: "Earlier answer" },
    { role: "user" as const, content: "Keep this latest learner message" },
  ];
  const structuredOutput = {
    name: "atlas_assessment",
    schema: {
      type: "object",
      properties: { decision: { type: "string", enum: ["needs_practice", "criteria_met"] } },
      required: ["decision"],
      additionalProperties: false,
    },
  };
  const input = {
    instructions: "Essential learning context and system instructions",
    messages,
    structuredOutput,
  };
  const bound = groqChatInputTokenBound(
    input,
    (chat) => encodeChat(chat).length,
    (schema) => encode(schema).length,
  );
  const serializedChatTokens = encodeChat([
    { role: "system", content: input.instructions },
    ...messages,
  ]).length;
  const schemaTokens = encode(JSON.stringify({
    name: structuredOutput.name,
    strict: true,
    schema: structuredOutput.schema,
  })).length;

  assert.equal(bound, serializedChatTokens + schemaTokens + 256);
  assert.ok(bound > serializedChatTokens);
  assert.equal(messages[messages.length - 1].content, "Keep this latest learner message");
});
