import { strict as assert } from "node:assert";
import { test } from "node:test";
import { dispatchGroqAtlasRequest } from "../supabase/functions/_shared/atlas/groqDispatch.ts";
import { resolveAtlasProviderConfig } from "../supabase/functions/_shared/atlas/provider.ts";

const config = () => resolveAtlasProviderConfig((key) => ({
  ATLAS_PROVIDER: "groq",
  GROQ_API_KEY: "synthetic-only",
})[key] ?? null);
const body = {
  instructions: "Synthetic adult learner context",
  input: [{ role: "user", content: "Synthetic learning question" }],
  max_output_tokens: 96,
};
const schema = {
  name: "atlas_assessment",
  schema: {
    type: "object",
    properties: { decision: { type: "string" } },
    required: ["decision"],
    additionalProperties: false,
  },
};
const chatUsage = {
  prompt_tokens: 12,
  completion_tokens: 8,
  total_tokens: 20,
  prompt_tokens_details: { cached_tokens: 0 },
  completion_tokens_details: { reasoning_tokens: 3 },
};

test("the dispatch boundary blocks unverified requests before any provider call", async () => {
  let fetchCalls = 0;
  let markedDispatched = false;
  const result = await dispatchGroqAtlasRequest({
    config: config(),
    body,
    structuredOutput: null,
    authorize: async () => false,
    markDispatched: () => { markedDispatched = true; },
    onResponseId: async () => assert.fail("blocked requests cannot record provider responses"),
    onUsage: () => assert.fail("blocked requests cannot report provider usage"),
    onFailure: () => assert.fail("blocked requests cannot observe provider failures"),
    onCooldown: async () => assert.fail("blocked requests cannot set provider cooldown"),
    onRelease: async () => assert.fail("blocked requests cannot release a latch"),
    fetchImpl: async () => {
      fetchCalls++;
      return new Response();
    },
  });
  assert.deepEqual(result, { kind: "blocked" });
  assert.equal(fetchCalls, 0);
  assert.equal(markedDispatched, false);
});

test("the dispatch boundary normalizes a real streamed completion and its usage", async () => {
  const frame = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
  const id = "synthetic-stream-id";
  const streamBody = frame({
    id,
    model: "openai/gpt-oss-120b",
    choices: [{ delta: { content: "Synthetic answer" }, finish_reason: null }],
  }) + frame({
    id,
    model: "openai/gpt-oss-120b",
    choices: [{ delta: {}, finish_reason: "stop" }],
    usage: chatUsage,
  }) + "data: [DONE]\n\n";
  const usage: unknown[] = [];
  const responseIds: string[] = [];
  let dispatched = false;
  let releases = 0;
  const result = await dispatchGroqAtlasRequest({
    config: config(),
    body,
    structuredOutput: null,
    authorize: async () => true,
    markDispatched: () => { dispatched = true; },
    onResponseId: async (value) => { responseIds.push(value); },
    onUsage: (value) => usage.push(value),
    onFailure: () => assert.fail("successful synthetic stream cannot fail"),
    onCooldown: async () => assert.fail("successful synthetic stream cannot cool down"),
    onRelease: async () => { releases++; },
    fetchImpl: async () => new Response(streamBody, { headers: { "content-type": "text/event-stream" } }),
  });
  assert.equal(dispatched, true);
  assert.equal(result.kind, "stream");
  if (result.kind !== "stream") return;
  const normalized = await new Response(result.body).text();
  await result.waitForProviderPersistence();
  assert.equal(releases, 1);
  assert.match(normalized, /Synthetic answer/);
  assert.match(normalized, /"reasoning_tokens":3/);
  assert.equal(usage.length, 1);
  assert.deepEqual(responseIds, [id]);
  assert.deepEqual(usage[0], {
    inputTokens: 12,
    cachedTokens: 0,
    outputTokens: 8,
    reasoningTokens: 3,
    responseId: id,
  });
});

test("strict StudyFlow uses the non-streaming schema path and retains usage", async () => {
  const sent: Record<string, unknown>[] = [];
  const usage: unknown[] = [];
  const result = await dispatchGroqAtlasRequest({
    config: config(),
    body,
    structuredOutput: schema,
    authorize: async () => true,
    markDispatched: () => undefined,
    onResponseId: async () => undefined,
    onUsage: (value) => usage.push(value),
    onFailure: () => assert.fail("successful structured response cannot fail"),
    onCooldown: async () => assert.fail("successful structured response cannot cool down"),
    onRelease: async () => undefined,
    fetchImpl: async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({
        id: "synthetic-structured-id",
        model: "openai/gpt-oss-120b",
        choices: [{ finish_reason: "stop", message: { content: '{"decision":"criteria_met"}' } }],
        usage: chatUsage,
      }), { headers: { "content-type": "application/json" } });
    },
  });
  assert.equal(result.kind, "structured");
  assert.equal(sent[0].stream, false);
  assert.equal((sent[0].response_format as { type: string }).type, "json_schema");
  assert.equal(usage.length, 1);
  if (result.kind === "structured") assert.equal(result.outputText, '{"decision":"criteria_met"}');
});

test("provider 429 sets a shared bounded cooldown and preserves Retry-After", async () => {
  const cooldowns: number[] = [];
  const result = await dispatchGroqAtlasRequest({
    config: config(),
    body,
    structuredOutput: null,
    authorize: async () => true,
    markDispatched: () => undefined,
    onResponseId: async () => undefined,
    onUsage: () => undefined,
    onFailure: () => undefined,
    onCooldown: async (seconds) => { cooldowns.push(seconds); },
    onRelease: async () => assert.fail("429 must persist a cooldown"),
    fetchImpl: async () => new Response('{"error":{"code":"rate_limit"}}', {
      status: 429,
      headers: { "retry-after": "13" },
    }),
  });
  assert.equal(result.kind, "http_error");
  assert.deepEqual(cooldowns, [13]);
  if (result.kind === "http_error") assert.equal(result.retryAfter, 13);
});

test("failed cooldown persistence never calls the release path", async () => {
  let released = false;
  await assert.rejects(() => dispatchGroqAtlasRequest({
    config: config(), body, structuredOutput: null,
    authorize: async () => true,
    markDispatched: () => undefined,
    onResponseId: async () => undefined,
    onUsage: () => undefined,
    onFailure: () => undefined,
    onCooldown: async () => { throw new Error("synthetic database outage"); },
    onRelease: async () => { released = true; },
    fetchImpl: async () => new Response("{}", { status: 429 }),
  }), /synthetic database outage/);
  assert.equal(released, false);
});

test("streamed provider rate limits are sanitized and set the shared cooldown", async () => {
  const cooldowns: number[] = [];
  const failures: string[] = [];
  const result = await dispatchGroqAtlasRequest({
    config: config(), body, structuredOutput: null,
    authorize: async () => true,
    markDispatched: () => undefined,
    onResponseId: async () => undefined,
    onUsage: () => assert.fail("provider error cannot report final usage"),
    onFailure: (failure) => failures.push(failure.category),
    onCooldown: async (seconds) => { cooldowns.push(seconds); },
    onRelease: async () => assert.fail("stream rate limit must persist a cooldown"),
    fetchImpl: async () => new Response(
      'data: {"error":{"code":"rate_limit_exceeded","message":"private learner text"}}\n\ndata: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } },
    ),
  });
  assert.equal(result.kind, "stream");
  if (result.kind !== "stream") return;
  const output = await new Response(result.body).text();
  await result.waitForProviderPersistence();
  assert.deepEqual(failures, ["rate_limit"]);
  assert.deepEqual(cooldowns, [60]);
  assert.match(output, /"code":"rate_limit"/);
  assert.doesNotMatch(output, /private learner text|\[DONE\]/);
});

test("an interrupted generation does not report a billable final usage record", async () => {
  const responseIds: string[] = [];
  const result = await dispatchGroqAtlasRequest({
    config: config(),
    body,
    structuredOutput: null,
    authorize: async () => true,
    markDispatched: () => undefined,
    onResponseId: async (id) => { responseIds.push(id); },
    onUsage: () => assert.fail("incomplete stream has no final metered usage"),
    onFailure: () => undefined,
    onCooldown: async () => undefined,
    onRelease: async () => assert.fail("interrupted streams keep the latch held"),
    fetchImpl: async () => new Response(
      'data: {"id":"synthetic-interrupted-id","model":"openai/gpt-oss-120b","choices":[{"index":0,"delta":{"content":"partial"},"finish_reason":null}]}\n\n',
      {
      headers: { "content-type": "text/event-stream" },
      },
    ),
  });
  assert.equal(result.kind, "stream");
  if (result.kind === "stream") {
    await assert.rejects(() => new Response(result.body).text(), /Interrupted/);
    await result.waitForProviderPersistence();
  }
  assert.deepEqual(responseIds, ["synthetic-interrupted-id"]);
});
