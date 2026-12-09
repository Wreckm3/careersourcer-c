export type AtlasProvider = "openai" | "lovable" | "groq";

export const GROQ_GPT_OSS_120B_MODEL = "openai/gpt-oss-120b";
export const GROQ_GPT_OSS_CONTEXT_WINDOW = 131_072;
export const DEFAULT_ATLAS_PROVIDER_TIMEOUT_MS = 60_000;
const MIN_ATLAS_PROVIDER_TIMEOUT_MS = 5_000;
const MAX_ATLAS_PROVIDER_TIMEOUT_MS = 120_000;
const MAX_ACCOUNTABLE_TOKENS = 2_000_000;
const MAX_GROQ_RESPONSE_ID_LENGTH = 200;
const MAX_GROQ_STRUCTURED_BODY_BYTES = 2_000_000;
export const GROQ_DEFAULT_COOLDOWN_SECONDS = 60;
export const GROQ_MAX_COOLDOWN_SECONDS = 86_400;

export function parseAtlasRetryAfterSeconds(value: string | null, nowMs = Date.now()): number {
  if (value) {
    const seconds = Number(value);
    const retryAt = Number.isFinite(seconds) ? nowMs + seconds * 1000 : Date.parse(value);
    if (Number.isFinite(retryAt)) {
      return Math.max(1, Math.min(GROQ_MAX_COOLDOWN_SECONDS, Math.ceil((retryAt - nowMs) / 1000)));
    }
  }
  return GROQ_DEFAULT_COOLDOWN_SECONDS;
}

export interface AtlasProviderConfig {
  provider: AtlasProvider;
  model: string;
  apiKey: string;
  /** Maximum lifetime of the upstream request and streamed response. */
  timeoutMs: number;
}

export type AtlasProviderFailureCategory =
  | "authentication"
  | "billing"
  | "model"
  | "request"
  | "rate_limit"
  | "timeout"
  | "provider"
  | "unknown";

export interface AtlasProviderFailure {
  /** HTTP status from the upstream provider, including 200 for streamed failures. */
  status: number | null;
  /** A small, whitelisted event label; never a provider-supplied string. */
  eventType: "error" | "response.failed" | "error_field" | "unknown";
  /** A sanitized, stable failure classification suitable for server logs. */
  category: AtlasProviderFailureCategory;
}

export interface AtlasProviderUsage {
  inputTokens: number;
  outputTokens: number;
  /** Null means that Groq did not provide a verifiable cache count. */
  cachedTokens: number | null;
  /** Reasoning is a subset of output tokens, never an additional charge. */
  reasoningTokens: number | null;
  responseId: string | null;
}

export type AtlasGroqMessage = { role: "user" | "assistant"; content: string };
export type AtlasGroqChatMessage = AtlasGroqMessage | { role: "system"; content: string };

export interface AtlasGroqStructuredOutput {
  name: string;
  schema: Record<string, unknown>;
}

export interface AtlasGroqStructuredCompletion {
  /** Only non-null after a normal `stop` choice with a string content body. */
  outputText: string | null;
  completed: boolean;
  usage: AtlasProviderUsage | null;
}

const MAX_PROVIDER_FAILURE_BODY_CHARS = 16_384;
// Responses terminal events may include instructions and the complete answer, not just usage.
// Keep the error-body limit unchanged and the SSE observer explicitly bounded.
const MAX_PROVIDER_SSE_FRAME_CHARS = 1_048_576;

export class AtlasProviderConfigurationError extends Error {
  constructor(message = "Atlas model provider is not configured.") {
    super(message);
    this.name = "AtlasProviderConfigurationError";
  }
}

export class AtlasProviderTimeoutError extends Error {
  constructor(message = "Atlas AI took too long to respond.") {
    super(message);
    this.name = "AtlasProviderTimeoutError";
  }
}

export type AtlasEnvironmentReader = (key: string) => string | null | undefined;

function readServerEnv(readEnv: AtlasEnvironmentReader, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = readEnv(key);
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function resolveAtlasProviderTimeout(readEnv: AtlasEnvironmentReader): number {
  const value = readServerEnv(readEnv, "ATLAS_PROVIDER_TIMEOUT_MS");
  if (!value) return DEFAULT_ATLAS_PROVIDER_TIMEOUT_MS;

  const timeoutMs = Number(value);
  return Number.isSafeInteger(timeoutMs) &&
      timeoutMs >= MIN_ATLAS_PROVIDER_TIMEOUT_MS &&
      timeoutMs <= MAX_ATLAS_PROVIDER_TIMEOUT_MS
    ? timeoutMs
    : DEFAULT_ATLAS_PROVIDER_TIMEOUT_MS;
}

export function resolveAtlasProviderConfig(readEnv: AtlasEnvironmentReader): AtlasProviderConfig {
  const configuredProvider = readServerEnv(readEnv, "ATLAS_PROVIDER", "ATLAS_MODEL_PROVIDER")?.toLowerCase();
  const provider: AtlasProvider = configuredProvider === undefined || configuredProvider === "openai"
    ? "openai"
    : configuredProvider === "lovable" || configuredProvider === "groq"
      ? configuredProvider
      : (() => { throw new AtlasProviderConfigurationError("Atlas provider selection is invalid."); })();
  const model = provider === "groq"
    ? readServerEnv(readEnv, "ATLAS_MODEL", "GROQ_MODEL") ?? GROQ_GPT_OSS_120B_MODEL
    : readServerEnv(readEnv, "ATLAS_MODEL", provider === "openai" ? "OPENAI_MODEL" : "LOVABLE_MODEL");
  const apiKey = provider === "groq" ? readServerEnv(readEnv, "GROQ_API_KEY") : readServerEnv(readEnv,
    "ATLAS_API_KEY",
    provider === "openai" ? "OPENAI_API_KEY" : "LOVABLE_API_KEY",
    provider === "openai" ? "ATLAS_OPENAI_API_KEY" : "ATLAS_LOVABLE_API_KEY",
  );

  if (!model || !apiKey || (provider === "groq" && model !== GROQ_GPT_OSS_120B_MODEL)) {
    throw new AtlasProviderConfigurationError();
  }

  return { provider, model, apiKey, timeoutMs: resolveAtlasProviderTimeout(readEnv) };
}

export function getAtlasProviderConfig(): AtlasProviderConfig {
  return resolveAtlasProviderConfig((key) => Deno.env.get(key));
}

/**
 * A configuration summary that is safe to place in a server log. API keys are
 * deliberately omitted and malformed model identifiers are not echoed.
 */
export function atlasProviderDiagnostics(config: AtlasProviderConfig) {
  return {
    provider: config.provider,
    model: /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/.test(config.model)
      ? config.model
      : "unrecognized",
    timeoutMs: config.timeoutMs,
  };
}

function safeTokenCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_ACCOUNTABLE_TOKENS;
}

function validGroqResponseId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_GROQ_RESPONSE_ID_LENGTH;
}

function assertGroqConfig(config: AtlasProviderConfig) {
  if (config.provider !== "groq" || config.model !== GROQ_GPT_OSS_120B_MODEL || !config.apiKey) {
    throw new AtlasProviderConfigurationError("Invalid Atlas Groq configuration.");
  }
}

function maxGroqOutput(body: Record<string, unknown>): number {
  const value = body.max_output_tokens;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > 16_000) {
    throw new AtlasProviderConfigurationError("Invalid Atlas Groq output limit.");
  }
  return value;
}

/**
 * The exact system/user/assistant sequence submitted to Groq. Keeping this
 * conversion centralized prevents token preflight and upstream dispatch from
 * accidentally counting different message representations.
 */
export function buildAtlasGroqChatMessages(body: Record<string, unknown>): AtlasGroqChatMessage[] {
  if (typeof body.instructions !== "string" || !body.instructions.trim() || !Array.isArray(body.input) ||
    body.input.length < 1 || body.input.length > 12) {
    throw new AtlasProviderConfigurationError("Invalid Atlas Groq request.");
  }

  const messages: AtlasGroqMessage[] = body.input.map((message) => {
    const item = asRecord(message);
    if (!item || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string" || !item.content) {
      throw new AtlasProviderConfigurationError("Invalid Atlas Groq request.");
    }
    return { role: item.role, content: item.content };
  });

  if (messages[messages.length - 1]?.role !== "user") {
    throw new AtlasProviderConfigurationError("Invalid Atlas Groq request.");
  }
  return [{ role: "system", content: body.instructions }, ...messages];
}

export function groqChatInputTokenBound(
  request: {
    instructions: string;
    messages: readonly AtlasGroqMessage[];
    structuredOutput?: AtlasGroqStructuredOutput;
  },
  countSerializedChat: (messages: readonly AtlasGroqChatMessage[]) => number,
  countSchemaText: (schema: string) => number,
): number {
  const messages = buildAtlasGroqChatMessages({
    instructions: request.instructions,
    input: [...request.messages],
  });
  const chatTokens = countSerializedChat(messages);
  const schemaTokens = request.structuredOutput
    ? countSchemaText(JSON.stringify({
      name: request.structuredOutput.name,
      strict: true,
      schema: request.structuredOutput.schema,
    }))
    : 0;
  const bound = chatTokens + schemaTokens + 256;
  if (!Number.isSafeInteger(bound) || bound <= 0 || bound > MAX_ACCOUNTABLE_TOKENS) {
    throw new Error("GPT-OSS token bound is unavailable.");
  }
  return bound;
}

function groqReasoningEffort(body: Record<string, unknown>): "low" | "medium" | "high" {
  const reasoning = asRecord(body.reasoning);
  const effort = reasoning?.effort;
  // GPT-OSS accepts low, medium, and high. Atlas's low-latency `none` mode
  // maps to the model's smallest supported effort rather than sending an
  // unsupported value that could cause retries.
  if (effort === undefined || effort === "none" || effort === "low") return "low";
  if (effort === "medium" || effort === "high") return effort;
  throw new AtlasProviderConfigurationError("Invalid Atlas Groq reasoning effort.");
}

function groqJsonObjectRequested(body: Record<string, unknown>) {
  const text = asRecord(body.text);
  const format = asRecord(text?.format);
  if (format === null) return false;
  if (format?.type === undefined || format?.type === "text") return false;
  if (format?.type === "json_object") return true;
  // Strict JSON Schema must use the dedicated non-streaming helper below.
  throw new AtlasProviderConfigurationError("Atlas Groq structured output requires strict non-streaming mode.");
}

function groqHeaders(apiKey: string, accept: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    Accept: accept,
    Authorization: `Bearer ${apiKey}`,
  };
}

function validStructuredOutput(value: AtlasGroqStructuredOutput): boolean {
  return !!value && typeof value.name === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value.name) &&
    !!value.schema && typeof value.schema === "object" && !Array.isArray(value.schema);
}

export function buildAtlasProviderRequest(config: AtlasProviderConfig, body: Record<string, unknown>) {
  if (config.provider === "groq") {
    assertGroqConfig(config);
    const messages = buildAtlasGroqChatMessages(body);
    return {
      url: "https://api.groq.com/openai/v1/chat/completions",
      init: {
        method: "POST",
        headers: groqHeaders(config.apiKey, "text/event-stream"),
        body: JSON.stringify({
          model: config.model,
          messages,
          max_completion_tokens: maxGroqOutput(body),
          stream: true,
          stream_options: { include_usage: true },
          include_reasoning: false,
          // Atlas never grants the model tools. Set this explicitly because
          // GPT-OSS supports tools by default.
          tool_choice: "none",
          reasoning_effort: groqReasoningEffort(body),
          ...(groqJsonObjectRequested(body) ? { response_format: { type: "json_object" } } : {}),
        }),
      } satisfies RequestInit,
    };
  }
  const url = config.provider === "openai"
    ? "https://api.openai.com/v1/responses"
    : "https://ai.gateway.lovable.dev/v1/responses";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  if (config.provider === "openai") {
    headers.Authorization = `Bearer ${config.apiKey}`;
  } else {
    headers.Authorization = `Bearer ${config.apiKey}`;
    headers["Lovable-API-Key"] = config.apiKey;
    headers["X-Lovable-AIG-SDK"] = "fetch";
  }

  return {
    url,
    init: {
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, model: config.model, stream: true, store: false,
      ...(config.provider === "openai" ? { service_tier: "default" } : {}),
    }),
    } satisfies RequestInit,
  };
}

function groqUsage(usage: unknown, responseId: unknown): AtlasProviderUsage | null {
  const record = asRecord(usage);
  const input = record?.prompt_tokens;
  const output = record?.completion_tokens;
  const total = record?.total_tokens;
  const inputDetails = asRecord(record?.prompt_tokens_details);
  const outputDetails = asRecord(record?.completion_tokens_details);
  const cached = inputDetails?.cached_tokens;
  const reasoning = outputDetails?.reasoning_tokens;
  if (!validGroqResponseId(responseId) || !safeTokenCount(input) || !safeTokenCount(output) ||
    !safeTokenCount(total) || total !== input + output || !safeTokenCount(cached) || cached > input ||
    (reasoning !== undefined && (!safeTokenCount(reasoning) || reasoning > output))) return null;
  return {
    inputTokens: input,
    outputTokens: output,
    cachedTokens: cached,
    reasoningTokens: typeof reasoning === "number" ? reasoning : null,
    responseId,
  };
}

export function buildAtlasGroqStructuredRequest(
  config: AtlasProviderConfig,
  body: Record<string, unknown>,
  structuredOutput: AtlasGroqStructuredOutput,
) {
  assertGroqConfig(config);
  if (!validStructuredOutput(structuredOutput)) {
    throw new AtlasProviderConfigurationError("Invalid Atlas structured-output schema.");
  }
  const messages = buildAtlasGroqChatMessages(body);
  return {
    url: "https://api.groq.com/openai/v1/chat/completions",
    init: {
      method: "POST",
      headers: groqHeaders(config.apiKey, "application/json"),
      body: JSON.stringify({
        model: config.model,
        messages,
        max_completion_tokens: maxGroqOutput(body),
        stream: false,
        include_reasoning: false,
        tool_choice: "none",
        reasoning_effort: groqReasoningEffort(body),
        response_format: {
          type: "json_schema",
          json_schema: {
            name: structuredOutput.name,
            strict: true,
            schema: structuredOutput.schema,
          },
        },
      }) satisfies RequestInit["body"],
    } satisfies RequestInit,
  };
}

export type AtlasGroqStructuredResult =
  | { kind: "complete"; outputText: string; responseId: string; usage: AtlasProviderUsage | null }
  | { kind: "incomplete"; responseId: string | null; usage: AtlasProviderUsage | null }
  | { kind: "http_error"; response: Response };

async function readBoundedBody(response: Response, maxBytes: number): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("Oversized Groq structured response");
  }
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new Error("Oversized Groq structured response");
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function completeAtlasGroqStructured(
  config: AtlasProviderConfig,
  body: Record<string, unknown>,
  structuredOutput: AtlasGroqStructuredOutput,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = config.timeoutMs,
): Promise<AtlasGroqStructuredResult> {
  const request = buildAtlasGroqStructuredRequest(config, body, structuredOutput);
  const abortController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, timeoutMs);
  try {
    const response = await fetchImpl(request.url, { ...request.init, signal: abortController.signal });
    if (timedOut) throw new AtlasProviderTimeoutError();
    if (!response.ok) return { kind: "http_error", response };
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("application/json")) {
      await response.body?.cancel().catch(() => undefined);
      return { kind: "incomplete", responseId: null, usage: null };
    }
    const text = await readBoundedBody(response, MAX_GROQ_STRUCTURED_BODY_BYTES);
    if (timedOut) throw new AtlasProviderTimeoutError();
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      return { kind: "incomplete", responseId: null, usage: null };
    }
    const completion = asRecord(payload);
    // Usage must be priced only against the exact requested model. A missing
    // or different response model cannot be reconciled to this rate snapshot.
    if (completion?.model !== config.model) {
      return { kind: "incomplete", responseId: null, usage: null };
    }
    const choices = completion?.choices;
    const choice = Array.isArray(choices) ? asRecord(choices[0]) : null;
    const message = asRecord(choice?.message);
    const responseId = validGroqResponseId(completion?.id) ? completion.id : null;
    const usage = groqUsage(completion?.usage, completion?.id);
    if (choice?.finish_reason !== "stop" || typeof message?.content !== "string" ||
      typeof message.refusal === "string" && message.refusal.length > 0) {
      return { kind: "incomplete", responseId, usage };
    }
    return responseId
      ? { kind: "complete", outputText: message.content, responseId, usage }
      : { kind: "incomplete", responseId: null, usage: null };
  } catch (error) {
    if (timedOut || abortController.signal.aborted) throw new AtlasProviderTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Convert Groq chat chunks to the Responses events consumed by Atlas. */
export function normalizeGroqStream(body: ReadableStream<Uint8Array>, model: string): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let pending = "";
  let responseId = "";
  let responseModel = "";
  let usage: UnknownRecord | null = null;
  let started = false;
  let finished = false;
  let completed = false;
  let failed = false;
  const emit = (controller: TransformStreamDefaultController<Uint8Array>, payload: unknown) =>
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
  const frame = (raw: string, controller: TransformStreamDefaultController<Uint8Array>) => {
    const data = raw.split(/\r?\n/).filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart()).join("\n").trim();
    if (!data) return;
    if (data === "[DONE]") {
      const normalizedUsage = groqUsage(usage, responseId);
      if (!finished || responseModel !== model || !normalizedUsage) throw new Error("Incomplete Groq stream");
      emit(controller, { type: "response.completed", response: { id: responseId, model: responseModel,
        usage: { input_tokens: normalizedUsage.inputTokens, output_tokens: normalizedUsage.outputTokens,
          total_tokens: normalizedUsage.inputTokens + normalizedUsage.outputTokens,
          input_tokens_details: { cached_tokens: normalizedUsage.cachedTokens },
          output_tokens_details: { reasoning_tokens: normalizedUsage.reasoningTokens } } } });
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      completed = true;
      return;
    }
    let parsed: unknown;
    try { parsed = JSON.parse(data); } catch { throw new Error("Malformed Groq stream"); }
    const event = asRecord(parsed);
    if (!event) throw new Error("Groq stream failed");
    if (event.error || event.type === "error") {
      // Never forward provider messages, which may contain learner data. The
      // observer needs a machine-readable rate-limit signal to persist the
      // shared cooldown before settlement.
      const category = classifyAtlasProviderFailure(null, event);
      emit(controller, { type: "error", error: { code: category === "rate_limit" ? "rate_limit" : "provider_error" } });
      failed = true;
      controller.terminate();
      return;
    }
    if (typeof event.id === "string") responseId = event.id;
    if (typeof event.model === "string") responseModel = event.model;
    if (!started && responseId && responseModel === model) {
      emit(controller, { type: "response.created", response: { id: responseId, model: responseModel } });
      started = true;
    }
    usage = asRecord(event.usage) ?? asRecord(asRecord(event.x_groq)?.usage) ?? usage;
    if (Array.isArray(event.choices)) for (const choice of event.choices) {
      const item = asRecord(choice);
      const delta = asRecord(item?.delta);
      if (typeof delta?.content === "string" && delta.content) emit(controller, { type: "response.output_text.delta", delta: delta.content });
      if (item?.finish_reason === "stop") finished = true;
      else if (item?.finish_reason != null) throw new Error("Groq completion was incomplete");
    }
  };
  const drain = (controller: TransformStreamDefaultController<Uint8Array>) => {
    while (true) {
      const match = pending.match(/\r?\n\r?\n/);
      if (!match || match.index === undefined) break;
      const current = pending.slice(0, match.index);
      pending = pending.slice(match.index + match[0].length);
      if (completed) throw new Error("Unexpected Groq stream data");
      frame(current, controller);
      if (failed) return;
    }
    if (pending.length > 1_000_000) throw new Error("Oversized Groq stream frame");
  };
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) { pending += decoder.decode(chunk, { stream: true }); drain(controller); },
    flush(controller) { pending += decoder.decode(); drain(controller); if (pending.trim() || !completed) throw new Error("Interrupted Groq stream"); },
  }));
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as UnknownRecord
    : null;
}

function providerEventType(payload: unknown): AtlasProviderFailure["eventType"] {
  const record = asRecord(payload);
  if (!record) return "unknown";
  if (record.type === "error") return "error";
  if (record.type === "response.failed") return "response.failed";
  return record.error ? "error_field" : "unknown";
}

function providerFailureSignals(payload: unknown): string {
  const record = asRecord(payload);
  const response = asRecord(record?.response);
  const error = asRecord(record?.error) ?? asRecord(response?.error);
  const signals = [
    record?.type,
    error?.code,
    error?.type,
  ];

  // Provider messages can contain request data. Only machine-oriented fields
  // participate in classification and none are emitted to logs.
  return signals
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
}

export function classifyAtlasProviderFailure(
  status: number | null,
  payload: unknown,
): AtlasProviderFailureCategory {
  const signals = providerFailureSignals(payload);

  if (status === 401 || status === 403) return "authentication";
  if (status === 402) return "billing";
  if (status === 429) return "rate_limit";
  if (status === 408 || status === 504) return "timeout";
  if (status !== null && status >= 500) return "provider";

  if (/(?:api[_-]?key|authentication|unauthori[sz]ed|forbidden|access[_-]?denied)/.test(signals)) {
    return "authentication";
  }
  if (/(?:quota|credit|billing|payment|insufficient[_-]?(?:funds|quota))/.test(signals)) {
    return "billing";
  }
  if (/(?:model[_-]?(?:not[_-]?found|unsupported|unavailable)|unsupported[_-]?model)/.test(signals)) {
    return "model";
  }
  if (/(?:rate[_-]?limit|too[_-]?many[_-]?requests)/.test(signals)) {
    return "rate_limit";
  }
  if (/(?:timeout|timed[_-]?out|deadline)/.test(signals)) return "timeout";
  if (/(?:invalid[_-]?(?:request|parameter)|validation|unprocessable|bad[_-]?request)/.test(signals)) {
    return "request";
  }
  if (status === 400 || status === 404 || status === 422) return "request";

  return "unknown";
}

export function describeAtlasProviderFailure(
  status: number | null,
  payload: unknown,
): AtlasProviderFailure {
  return {
    status,
    eventType: providerEventType(payload),
    category: classifyAtlasProviderFailure(status, payload),
  };
}

function parseSsePayload(frame: string): unknown {
  const data = frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n")
    .trim();

  if (!data || data === "[DONE]") return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export interface AtlasProviderUsageSummary {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}

export function parseAtlasProviderUsage(payload: unknown): AtlasProviderUsageSummary | null {
  const event = asRecord(payload);
  if (event?.type !== "response.completed" && event?.type !== "response.incomplete" &&
    event?.type !== "response.failed") return null;
  const response = asRecord(event.response);
  const usage = asRecord(response?.usage);
  const details = asRecord(usage?.input_tokens_details);
  const input = usage?.input_tokens;
  const output = usage?.output_tokens;
  const cached = details?.cached_tokens;
  if (!safeTokenCount(input) || !safeTokenCount(output) || !safeTokenCount(cached) || cached > input) return null;
  return { inputTokens: input, outputTokens: output, cachedTokens: cached };
}

function parseProviderFailurePayload(body: string): unknown {
  const value = body.trim();
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return parseSsePayload(value);
  }
}

async function readProviderFailurePayload(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return null;

  const decoder = new TextDecoder();
  let body = "";
  try {
    while (body.length <= MAX_PROVIDER_FAILURE_BODY_CHARS) {
      const { done, value } = await reader.read();
      if (done) break;
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } catch {
    return null;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  return body.length <= MAX_PROVIDER_FAILURE_BODY_CHARS
    ? parseProviderFailurePayload(body)
    : null;
}

/** Reads a failed non-streaming provider response without retaining raw text. */
export async function getAtlasProviderFailure(response: Response): Promise<AtlasProviderFailure> {
  return describeAtlasProviderFailure(response.status, await readProviderFailurePayload(response));
}

/**
 * Inspects SSE failure events while passing every byte through unchanged. The
 * observer receives only a whitelisted event label and categorized failure;
 * neither provider messages nor learner prompts are retained or logged.
 */
export function observeAtlasProviderSseStream(
  body: ReadableStream<Uint8Array>,
  status: number,
  onFailure: (failure: AtlasProviderFailure) => void,
  onUsage?: (usage: AtlasProviderUsageSummary) => void,
  onEvent?: (payload: unknown) => void,
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  let pending = "";
  let reported = false;
  let droppingFrame = false;
  let oversizeReported = false;
  const reportOversize = () => {
    if (!oversizeReported) console.warn("Atlas provider SSE frame exceeded inspection limit");
    oversizeReported = true;
  };

  const inspect = (frame: string) => {
    if (frame.length > MAX_PROVIDER_SSE_FRAME_CHARS) { reportOversize(); return; }
    const payload = parseSsePayload(frame);
    onEvent?.(payload);
    const usage = parseAtlasProviderUsage(payload);
    if (usage && onUsage) {
      try {
        onUsage(usage);
      } catch {
        // Usage telemetry must never disrupt an answer stream.
      }
    }
    if (reported) return;
    const eventType = providerEventType(payload);
    if (eventType === "unknown") return;

    reported = true;
    try {
      onFailure(describeAtlasProviderFailure(status, payload));
    } catch {
      // Telemetry must never disrupt an answer stream.
    }
  };

  const inspectCompleteFrames = () => {
    while (true) {
      const separator = pending.match(/\r?\n\r?\n/);
      if (!separator || separator.index === undefined) break;
      const frame = pending.slice(0, separator.index);
      pending = pending.slice(separator.index + separator[0].length);
      if (!droppingFrame) inspect(frame);
      droppingFrame = false;
    }

    // Drop a too-large frame until its real delimiter. Keep at most three trailing
    // characters so a CRLF delimiter split across chunks remains detectable.
    if (droppingFrame || pending.length > MAX_PROVIDER_SSE_FRAME_CHARS) {
      if (!droppingFrame) reportOversize();
      droppingFrame = true;
      pending = pending.slice(-3);
    }
  };

  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      pending += decoder.decode(chunk, { stream: true });
      inspectCompleteFrames();
      controller.enqueue(chunk);
    },
    flush() {
      pending += decoder.decode();
      inspectCompleteFrames();
      if (!droppingFrame) inspect(pending);
    },
  }));
}

function withProviderStreamTimeout(
  body: ReadableStream<Uint8Array>,
  abortController: AbortController,
  timeoutId: ReturnType<typeof setTimeout>,
): ReadableStream<Uint8Array> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let output: ReadableStreamDefaultController<Uint8Array> | null = null;
  let settled = false;
  const timeoutError = new AtlasProviderTimeoutError();

  const cleanup = () => {
    clearTimeout(timeoutId);
    abortController.signal.removeEventListener("abort", onAbort);
  };

  const failForTimeout = () => {
    if (settled) return;
    settled = true;
    void reader?.cancel(timeoutError).catch(() => undefined);
    output?.error(timeoutError);
    cleanup();
  };

  const onAbort = () => failForTimeout();

  return new ReadableStream<Uint8Array>({
    start(controller) {
      output = controller;
      reader = body.getReader();
      abortController.signal.addEventListener("abort", onAbort, { once: true });

      if (abortController.signal.aborted) {
        failForTimeout();
        return;
      }

      void (async () => {
        try {
          while (!settled) {
            const { done, value } = await reader!.read();
            if (done) {
              settled = true;
              cleanup();
              controller.close();
              return;
            }
            controller.enqueue(value);
          }
        } catch (error) {
          if (!settled) {
            settled = true;
            cleanup();
            controller.error(abortController.signal.aborted ? timeoutError : error);
          }
        } finally {
          reader?.releaseLock();
        }
      })();
    },
    cancel(reason) {
      if (!settled) {
        settled = true;
        cleanup();
      }
      return reader?.cancel(reason) ?? Promise.resolve();
    },
  });
}

/**
 * Keeps the provider timeout alive until its streamed body closes, errors, or
 * the caller cancels it. This prevents an upstream that sends headers and
 * then stalls from leaving an Atlas request open indefinitely.
 */
export async function streamAtlasCompletion(
  config: AtlasProviderConfig,
  body: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = config.timeoutMs,
) {
  const request = buildAtlasProviderRequest(config, body);
  const abortController = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, timeoutMs);

  try {
    const response = await fetchImpl(request.url, {
      ...request.init,
      signal: abortController.signal,
    });

    if (timedOut) {
      await response.body?.cancel().catch(() => undefined);
      throw new AtlasProviderTimeoutError();
    }

    if (!response.body) {
      clearTimeout(timeoutId);
      return response;
    }

    const timedBody = withProviderStreamTimeout(response.body, abortController, timeoutId);
    return new Response(
      config.provider === "groq" && response.ok && response.headers.get("content-type")?.toLowerCase().includes("text/event-stream")
        ? normalizeGroqStream(timedBody, config.model) : timedBody,
      {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      },
    );
  } catch (error) {
    clearTimeout(timeoutId);
    if (timedOut) throw new AtlasProviderTimeoutError();
    throw error;
  }
}
