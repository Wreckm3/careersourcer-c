import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { buildAtlasProviderRequest, resolveAtlasProviderConfig, streamAtlasCompletion, AtlasProviderConfigurationError } from "../supabase/functions/_shared/atlas/provider.ts";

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
      frame({ id, model, choices: [{ delta: {}, finish_reason: "stop" }], x_groq: { usage: { prompt_tokens: 10, completion_tokens: 7, total_tokens: 17, completion_tokens_details: { reasoning_tokens: 3 } } } }) + "data: [DONE]\n\n");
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
});
