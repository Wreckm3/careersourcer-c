import { strict as assert } from "node:assert";
import { test } from "node:test";
import { trimGroqConversation, type GroqMessage } from "../supabase/functions/_shared/atlas/groqPreflight";

const conversation: GroqMessage[] = [
  { role: "user", content: "old question" },
  { role: "assistant", content: "old answer" },
  { role: "user", content: "latest question" },
];

test("preflight retains instructions and newest complete turn while trimming oldest context", async () => {
  const observed: string[] = [];
  const result = await trimGroqConversation("learning context", conversation, 2, ({ instructions, messages }) => {
    observed.push(instructions);
    return messages.length;
  });
  assert.deepEqual(result, { status: "allowed", messages: conversation.slice(2), inputTokenBound: 1, removedMessages: 2 });
  assert.deepEqual(observed, ["learning context", "learning context"]);
  assert.equal(conversation.length, 3);
});

test("preflight preserves all context when the verified bound fits", async () => {
  const result = await trimGroqConversation("instructions", conversation, 3, () => 3);
  assert.deepEqual(result, { status: "allowed", messages: conversation, inputTokenBound: 3, removedMessages: 0 });
});

test("preflight rejects an oversized latest message instead of silently trimming it", async () => {
  assert.deepEqual(await trimGroqConversation("instructions", conversation, 1, () => 2), { status: "too_large" });
});

test("preflight fails closed for missing, faulty, or malformed bounds", async () => {
  assert.deepEqual(await trimGroqConversation("instructions", conversation, 10), { status: "unavailable" });
  for (const value of [-1, 0, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(await trimGroqConversation("instructions", conversation, 10, () => value), { status: "unavailable" });
  }
  assert.deepEqual(await trimGroqConversation("instructions", conversation, 10, () => { throw new Error("counter failed"); }), { status: "unavailable" });
  assert.deepEqual(await trimGroqConversation("instructions", conversation.slice(0, 2), 10, () => 1), { status: "unavailable" });
});
