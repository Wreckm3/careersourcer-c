import { finalMeteredUsage, type MeteredUsage } from "./metering.ts";
import {
  completeAtlasGroqStructured,
  GROQ_DEFAULT_COOLDOWN_SECONDS,
  observeAtlasProviderSseStream,
  parseAtlasRetryAfterSeconds,
  streamAtlasCompletion,
  type AtlasGroqStructuredOutput,
  type AtlasProviderConfig,
  type AtlasProviderFailure,
} from "./provider.ts";

type GroqDispatchInput = {
  config: AtlasProviderConfig;
  body: Record<string, unknown>;
  structuredOutput: AtlasGroqStructuredOutput | null;
  authorize: () => Promise<boolean>;
  markDispatched: () => void;
  onResponseId: (responseId: string) => Promise<void>;
  onUsage: (usage: MeteredUsage) => void;
  onFailure: (failure: AtlasProviderFailure) => void;
  onCooldown: (seconds: number) => Promise<void>;
  /** Releases the durable dispatch latch only after a known non-rate-limited response. */
  onRelease: () => Promise<void>;
  fetchImpl?: typeof fetch;
};

export type GroqDispatchResult =
  | { kind: "blocked" }
  | { kind: "structured"; outputText: string; usage: MeteredUsage | null }
  | { kind: "incomplete"; usage: MeteredUsage | null }
  | { kind: "http_error"; response: Response; retryAfter: number | null }
  | { kind: "invalid_response" }
  | { kind: "stream"; body: ReadableStream<Uint8Array>; waitForProviderPersistence: () => Promise<void> };

function meteredUsage(
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number | null;
    reasoningTokens: number | null;
    responseId: string | null;
  } | null,
): MeteredUsage | null {
  if (!usage || usage.cachedTokens === null || !usage.responseId) return null;
  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cachedTokens: usage.cachedTokens,
    reasoningTokens: usage.reasoningTokens,
    responseId: usage.responseId,
  };
}

export async function dispatchGroqAtlasRequest(input: GroqDispatchInput): Promise<GroqDispatchResult> {
  if (!await input.authorize()) return { kind: "blocked" };
  input.markDispatched();

  if (input.structuredOutput) {
    const result = await completeAtlasGroqStructured(
      input.config,
      input.body,
      input.structuredOutput,
      input.fetchImpl,
    );
    if (result.kind === "http_error") {
      const retryAfter = result.response.status === 429
        ? parseAtlasRetryAfterSeconds(result.response.headers.get("retry-after"))
        : null;
      if (retryAfter !== null) await input.onCooldown(retryAfter);
      else await input.onRelease();
      return { kind: "http_error", response: result.response, retryAfter };
    }
    if (result.responseId) await input.onResponseId(result.responseId);
    const usage = meteredUsage(result.usage);
    if (usage) input.onUsage(usage);
    if (result.kind === "complete" || result.responseId && usage) await input.onRelease();
    return result.kind === "complete" && usage
      ? { kind: "structured", outputText: result.outputText, usage }
      : { kind: "incomplete", usage };
  }

  const response = await streamAtlasCompletion(input.config, input.body, input.fetchImpl);
  if (!response.ok || !response.body) {
    const retryAfter = response.status === 429
      ? parseAtlasRetryAfterSeconds(response.headers.get("retry-after"))
      : null;
    if (retryAfter !== null) await input.onCooldown(retryAfter);
    else await input.onRelease();
    return { kind: "http_error", response, retryAfter };
  }
  if (!response.headers.get("content-type")?.toLowerCase().includes("text/event-stream")) {
    await response.body.cancel().catch(() => undefined);
    return { kind: "invalid_response" };
  }

  let cooldownUpdate: Promise<void> | null = null;
  let metadataPersistence: Promise<void> | null = null;
  let metadataPersistenceFailed = false;
  let completed = false;
  let failureObserved = false;
  let cleanEnd = false;
  const body = observeAtlasProviderSseStream(
    response.body,
    response.status,
    (failure) => {
      failureObserved = true;
      input.onFailure(failure);
      if (failure.category === "rate_limit") cooldownUpdate ??= input.onCooldown(GROQ_DEFAULT_COOLDOWN_SECONDS);
    },
    undefined,
    (payload) => {
      if (payload && typeof payload === "object" && !Array.isArray(payload)) {
        const event = payload as Record<string, unknown>;
        if (event.type === "response.completed") completed = true;
        const response = event.response;
        const responseId = typeof event.id === "string"
          ? event.id
          : event.type === "response.created" && response && typeof response === "object" &&
              !Array.isArray(response) && typeof (response as Record<string, unknown>).id === "string"
            ? (response as Record<string, unknown>).id as string
            : null;
        if (responseId) {
          metadataPersistence ??= input.onResponseId(responseId).catch(() => {
            metadataPersistenceFailed = true;
          });
        }
      }
      const usage = finalMeteredUsage(payload, input.config.model);
      if (usage) input.onUsage(usage);
    },
  );
  const reader = body.getReader();
  const guardedBody = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const chunk = await reader.read();
        if (chunk.done) { cleanEnd = true; controller.close(); }
        else controller.enqueue(chunk.value);
      } catch (error) { controller.error(error); }
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  return {
    kind: "stream",
    body: guardedBody,
    waitForProviderPersistence: async () => {
      await Promise.all([cooldownUpdate, metadataPersistence]);
      if (metadataPersistenceFailed) throw new Error("Groq provider response reference was not recorded.");
      if (cleanEnd && completed && !failureObserved) await input.onRelease();
    },
  };
}
