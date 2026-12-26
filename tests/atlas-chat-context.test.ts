import assert from "node:assert/strict";
import { test } from "node:test";
import { limitAtlasRequestMessages } from "../src/lib/atlas/conversationHistory";

test("a follow-up keeps the full transcript but bounds the request sent to Atlas", () => {
  const transcript = Array.from({ length: 8 }, (_, i) => [
    { role: "user" as const, content: "Question " + i },
    { role: "assistant" as const, content: "a".repeat(3500) },
  ]).flat();
  const followUp = { role: "user" as const, content: "Explain that last step" };
  const request = limitAtlasRequestMessages([...transcript, followUp]);
  assert.equal(request.length, 12);
  assert.equal(request[10].content.length, 2000);
  assert.deepEqual(request[11], followUp);
  assert.equal(transcript[15].content.length, 3500);
});
