/** Only final, model-matched usage from the supported text Responses API is priced. */
export interface MeteredUsage {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  reasoningTokens: number | null;
  responseId: string;
}
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function tokenCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 2000000;
}
// Hosted-tool counters are separate from text usage. The Responses API can
// return nested zero counters on a text-only request. Only the documented
// zero-valued shapes are supported; unknown or charged tools stay unresolved.
function zeroCounterObject(value: unknown, required: string[], optional: string[] = []): boolean {
  const counters = record(value);
  return counters !== null && required.every(key => counters[key] === 0) &&
    Object.entries(counters).every(([key, count]) =>
      (required.includes(key) || optional.includes(key)) && count === 0);
}
function zeroHostedToolUsage(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  const tools = record(value);
  if (!tools) return false;
  return Object.entries(tools).every(([family, counts]) => {
    if (family === "web_search") return zeroCounterObject(counts, ["num_requests"]);
    if (family !== "image_gen") return false;
    const image = record(counts);
    if (!image) return false;
    const required = ["input_tokens", "output_tokens", "total_tokens"];
    const optional = ["cached_tokens"];
    if (!required.every(key => image[key] === 0) ||
        !zeroCounterObject(image.input_tokens_details, ["image_tokens", "text_tokens"])) return false;
    return Object.entries(image).every(([key, count]) => {
      if (required.includes(key) || optional.includes(key)) return count === 0;
      if (key === "input_tokens_details" || key === "output_tokens_details") {
        return zeroCounterObject(count, ["image_tokens", "text_tokens"]);
      }
      if (key === "cached_tokens_details") {
        return zeroCounterObject(count, ["cached_image_tokens", "cached_text_tokens"]);
      }
      return false;
    });
  });
}

export function finalMeteredUsage(payload: unknown, model: string, onRejected?: (reason: string) => void): MeteredUsage | null {
  // Report only constant diagnostic codes; never the provider payload or learner text.
  const reject = (reason: string): null => {
    try { onRejected?.(reason); } catch { /* Diagnostics cannot affect billing. */ }
    return null;
  };
  const event = record(payload);
  if (event?.type !== "response.completed" && event?.type !== "response.incomplete" && event?.type !== "response.failed") return null;
  const response = record(event.response);
  if (response?.model !== model) return reject("model_mismatch");
  if (typeof response.id !== "string" || !response.id || response.id.length > 200) return reject("invalid_response_id");
  // Only ordinary standard text pricing is configured. Unsupported paid cache writes,
  // service tiers and tool charges must stay unresolved, not silently be treated as free.
  if (response.service_tier !== undefined && response.service_tier !== null && response.service_tier !== "default") return reject("unsupported_service_tier");
  const usage = record(response.usage);
  const details = record(usage?.input_tokens_details);
  const outputDetails = record(usage?.output_tokens_details);
  const input = usage?.input_tokens, cached = details?.cached_tokens, output = usage?.output_tokens;
  if (!tokenCount(input) || !tokenCount(cached) || !tokenCount(output) || cached > input) return reject("invalid_token_counts");
  const reasoning = outputDetails?.reasoning_tokens;
  if (reasoning !== undefined && (!tokenCount(reasoning) || reasoning > output)) return reject("invalid_reasoning_count");
  if (details?.cache_write_tokens !== undefined && details.cache_write_tokens !== 0) return reject("unsupported_cache_writes");
  const writes = record(details?.cache_write_tokens_details);
  if (writes && Object.values(writes).some((value) => value !== 0)) return reject("unsupported_cache_writes");
  if (usage?.total_tokens !== undefined && usage.total_tokens !== input + output) return reject("invalid_total_tokens");
  // Validate both locations: a zero-valued field must not mask a charged one.
  if (!zeroHostedToolUsage(usage?.tool_usage) || !zeroHostedToolUsage(response.tool_usage)) {
    return reject("unsupported_tool_usage");
  }
  return {
    inputTokens: input,
    cachedTokens: cached,
    outputTokens: output,
    reasoningTokens: typeof reasoning === "number" ? reasoning : null,
    responseId: response.id,
  };
}

/** Await settlement on successful close, read error, and explicit cancellation. */
export function withMeteredSettlement(body: ReadableStream<Uint8Array>, settle: () => Promise<void>): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let finished: Promise<void> | undefined;
  let cancelled = false;
  const finish = () => finished ??= Promise.resolve().then(settle);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) { await finish(); if (!cancelled) controller.close(); }
        else if (!cancelled) controller.enqueue(value);
      } catch (error) {
        try { await finish(); } finally { if (!cancelled) controller.error(error); }
      }
    },
    async cancel(reason) {
      cancelled = true;
      try { await reader.cancel(reason); } finally { await finish(); }
    },
  });
}
