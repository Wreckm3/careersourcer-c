import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  buildAtlasProviderRequest,
  buildAtlasGroqStructuredRequest,
  completeAtlasGroqStructured,
  parseAtlasRetryAfterSeconds,
  resolveAtlasProviderConfig,
  streamAtlasCompletion,
  AtlasProviderConfigurationError,
} from "../supabase/functions/_shared/atlas/provider.ts";

const config = () => resolveAtlasProviderConfig((key) => ({ ATLAS_PROVIDER: "groq", GROQ_API_KEY: "synthetic-key" })[key] ?? null);
const requestBody = { instructions: "Teach", input: [{ role: "user", content: "Hello" }], max_output_tokens: 128 };

describe("Groq Atlas provider", () => {
  it("builds only the supported chat request and requires the Groq secret", () => {
    const request = buildAtlasProviderRequest(config(), requestBody);
    const body = JSON.parse(request.init.body as string);
    assert.equal(request.url, "https://api.groq.com/openai/v1/chat/completions");
    assert.deepEqual(body.messages, [{ role: "system", content: "Teach" }, ...requestBody.input]);
    assert.equal(body.max_completion_tokens, 128);
    assert.equal(body.include_reasoning, false);
    assert.equal(body.tools, undefined);
    assert.throws(() => resolveAtlasProviderConfig((key) => key === "ATLAS_PROVIDER" ? "groq" : null), AtlasProviderConfigurationError);
    assert.throws(() => resolveAtlasProviderConfig((key) => ({ ATLAS_PROVIDER: "groq", GROQ_API_KEY: "synthetic", ATLAS_MODEL: "other" })[key] ?? null), AtlasProviderConfigurationError);
  });

  it("normalizes split UTF-8 chunks and usage without forwarding reasoning", async () => {
    const frame = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
    const id = "synthetic-id", model = "openai/gpt-oss-120b";
    const bytes = new TextEncoder().encode(frame({ id, model, choices: [{ delta: { content: "Habari 🌍", reasoning: "private reasoning" }, finish_reason: null }] }) +
      frame({ id, model, choices: [{ delta: {}, finish_reason: "stop" }], x_groq: { usage: { prompt_tokens: 10, completion_tokens: 7, total_tokens: 17, prompt_tokens_details: { cached_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 3 } } } }) + "data: [DONE]\n\n");
    const response = await streamAtlasCompletion(config(), requestBody, async () => new Response(new ReadableStream({
      start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close(); },
    }), { headers: { "content-type": "text/event-stream" } }));
    const result = await response.text();
    assert.match(result, /Habari 🌍/);
    assert.match(result, /"reasoning_tokens":3/);
    assert.match(result, /"input_tokens":10/);
    assert.doesNotMatch(result, /private reasoning/);
    assert.match(result, /response.completed/);
  });

  it("rejects interrupted or incomplete streams and preserves HTTP errors", async () => {
    const interrupted = await streamAtlasCompletion(config(), requestBody, async () => new Response('data: {"choices":[]}\n\n', { headers: { "content-type": "text/event-stream" } }));
    await assert.rejects(() => interrupted.text(), /Interrupted/);
    const limited = await streamAtlasCompletion(config(), requestBody, async () => new Response('{"error":{"code":"rate_limit"}}', { status: 429, headers: { "retry-after": "12" } }));
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get("retry-after"), "12");
  });

  it("uses a strict non-streaming schema request and validates provider usage", async () => {
    const schema = {
      type: "object",
      properties: { answer: { type: "string" } },
      required: ["answer"],
      additionalProperties: false,
    };
    const structured = { name: "atlas_test", schema };
    const request = buildAtlasGroqStructuredRequest(config(), requestBody, structured);
    const sent = JSON.parse(request.init.body as string);
    assert.equal(sent.stream, false);
    assert.equal(sent.response_format.type, "json_schema");
    assert.equal(sent.response_format.json_schema.strict, true);
    assert.equal(sent.tool_choice, "none");

    const result = await completeAtlasGroqStructured(config(), requestBody, structured, async () =>
      new Response(JSON.stringify({
        id: "synthetic-structured",
        model: "openai/gpt-oss-120b",
        choices: [{ finish_reason: "stop", message: { content: '{"answer":"ok"}' } }],
        usage: {
          prompt_tokens: 12,
          completion_tokens: 8,
          total_tokens: 20,
          prompt_tokens_details: { cached_tokens: 0 },
          completion_tokens_details: { reasoning_tokens: 3 },
        },
      }), { headers: { "content-type": "application/json" } }),
    );
    assert.equal(result.kind, "complete");
    if (result.kind === "complete") {
      assert.equal(result.outputText, '{"answer":"ok"}');
      assert.equal(result.usage?.cachedTokens, 0);
      assert.equal(result.usage?.reasoningTokens, 3);
    }

    const invalidUsage = await completeAtlasGroqStructured(config(), requestBody, structured, async () =>
      new Response(JSON.stringify({
        id: "synthetic-incomplete-usage",
        model: "openai/gpt-oss-120b",
        choices: [{ finish_reason: "stop", message: { content: '{"answer":"ok"}' } }],
        usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 21 },
      }), { headers: { "content-type": "application/json" } }),
    );
    assert.equal(invalidUsage.kind, "complete");
    if (invalidUsage.kind === "complete") assert.equal(invalidUsage.usage, null);
  });

  it("classifies truncated structured completions and malformed provider bodies as incomplete", async () => {
    const schema = { name: "atlas_test", schema: { type: "object" } };
    const truncated = await completeAtlasGroqStructured(config(), requestBody, schema, async () =>
      new Response(JSON.stringify({
        id: "synthetic-truncated",
        model: "openai/gpt-oss-120b",
        choices: [{ finish_reason: "length", message: { content: '{"answer":' } }],
        usage: {
          prompt_tokens: 12,
          completion_tokens: 8,
          total_tokens: 20,
          prompt_tokens_details: { cached_tokens: 0 },
          completion_tokens_details: { reasoning_tokens: 3 },
        },
      }), { headers: { "content-type": "application/json" } }),
    );
    assert.equal(truncated.kind, "incomplete");
    if (truncated.kind === "incomplete") {
      assert.equal(truncated.responseId, "synthetic-truncated");
      assert.equal(truncated.usage?.outputTokens, 8);
      assert.equal(truncated.usage?.reasoningTokens, 3);
    }

    const malformedBody = await completeAtlasGroqStructured(config(), requestBody, schema, async () =>
      new Response('{"id":', { headers: { "content-type": "application/json" } }),
    );
    assert.deepEqual(malformedBody, { kind: "incomplete", responseId: null, usage: null });
  });

  it("bounds and parses shared provider retry-after values", () => {
    assert.equal(parseAtlasRetryAfterSeconds("12", 0), 12);
    assert.equal(parseAtlasRetryAfterSeconds("0", 0), 1);
    assert.equal(parseAtlasRetryAfterSeconds("999999", 0), 86_400);
    assert.equal(parseAtlasRetryAfterSeconds(null, 0), 60);
  });

  it("never prices or accepts structured usage from a missing or different model", async () => {
    for (const model of [undefined, "another-model"]) {
      const result = await completeAtlasGroqStructured(config(), requestBody,
        { name: "atlas_test", schema: { type: "object" } }, async () =>
          new Response(JSON.stringify({
            id: "synthetic-id", model,
            choices: [{ finish_reason: "stop", message: { content: '{"answer":"ok"}' } }],
            usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20,
              prompt_tokens_details: { cached_tokens: 0 } },
          }), { headers: { "content-type": "application/json" } }),
      );
      assert.deepEqual(result, { kind: "incomplete", responseId: null, usage: null });
    }
  });
});
