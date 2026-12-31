export interface AtlasSseUpdate {
  text?: string;
  replace?: boolean;
  partDone?: boolean;
  error?: string;
  completed?: boolean;
  interrupted?: boolean;
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as UnknownRecord
    : null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

// A streamed space or newline is meaningful even if it is the entire delta.
function asFragment(value: unknown): string | null {
  return typeof value === "string" && value.length ? value : null;
}

function responseOutputText(response: unknown): string | null {
  const record = asRecord(response);
  if (!record) return null;

  const direct = asText(record.output_text);
  if (direct) return direct;

  const output = Array.isArray(record.output) ? record.output : [];
  const text = output.flatMap((item) => {
    const content = asRecord(item)?.content;
    return Array.isArray(content)
      ? content.map((part) => asFragment(asRecord(part)?.text)).filter((value): value is string => Boolean(value))
      : [];
  }).join("");

  return text || null;
}

function providerError(payload: UnknownRecord): string | null {
  if (payload.type === "error" || payload.type === "response.failed") {
    return "Atlas provider returned an error. Please try again.";
  }

  return payload.error ? "Atlas provider returned an error. Please try again." : null;
}

/** Parses one complete SSE frame without exposing provider payloads to the UI. */
export function parseAtlasSseFrame(frame: string): AtlasSseUpdate | null {
  const data = frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n")
    .trim();

  if (!data) return null;
  if (data === "[DONE]") return { completed: true };

  try {
    const payload = asRecord(JSON.parse(data));
    if (!payload) return { error: "Atlas returned an unreadable response. Please try again." };

    const error = providerError(payload);
    if (error) return { error };

    if (payload.type === "response.output_text.delta") {
      const delta = asFragment(payload.delta);
      return delta ? { text: delta } : null;
    }

    if (payload.type === "response.output_text.done") {
      const text = asText(payload.text) ?? asText(payload.output_text) ?? asText(payload.delta);
      return text ? { text, partDone: true } : null;
    }

    if (payload.type === "response.incomplete" ||
        (payload.type === "response.completed" && asRecord(payload.response)?.status === "incomplete")) {
      const text = responseOutputText(payload.response);
      return text ? { text, replace: true, interrupted: true } : { interrupted: true };
    }
    if (payload.type === "response.completed") {
      const text = responseOutputText(payload.response);
      return text ? { text, replace: true, completed: true } : { completed: true };
    }

    const choices = Array.isArray(payload.choices) ? payload.choices : [];
    const choice = asRecord(choices[0]);
    const delta = asFragment(asRecord(choice?.delta)?.content);
    const isFinalChoice = Boolean(asText(choice?.finish_reason));
    if (delta) return { text: delta, completed: isFinalChoice };

    const messageText = asText(asRecord(choice?.message)?.content) ?? asText(payload.output_text);
    return messageText
      ? { text: messageText, replace: true, completed: isFinalChoice }
      : isFinalChoice ? { completed: true } : null;
  } catch {
    return { error: "Atlas returned an unreadable response. Please try again." };
  }
}

export function mergeAtlasText(current: string, update: AtlasSseUpdate): string {
  if (!update.text) return current;
  // A part-completion event repeats the streamed part; the full terminal
  // response, when available, is the authoritative replacement.
  if (update.partDone) return current || update.text;
  return update.replace ? update.text : current + update.text;
}

export function requireAtlasAnswer(answer: string, completed: boolean): string {
  if (!completed) {
    throw new Error("Atlas response ended before completion. Please try again.");
  }
  if (!answer.trim()) {
    throw new Error("Atlas returned no readable response. Please try again.");
  }
  return answer;
}
