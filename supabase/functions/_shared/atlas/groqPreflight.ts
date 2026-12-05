/**
 * Trims only older conversation turns; instructions and the latest learner
 * message are never truncated. A counter is intentionally not supplied here:
 * Groq owns the Chat Completions message serialization. A caller may only use
 * this for dispatch once a counter's conservative bound has been verified for
 * that serialization and model. Missing or invalid counts fail closed.
 */
export type GroqMessage = { role: "user" | "assistant"; content: string };
export type GroqVerifiedInputBound = (request: {
  instructions: string;
  messages: readonly GroqMessage[];
}) => number | Promise<number>;

export type GroqPreflightResult =
  | { status: "allowed"; messages: GroqMessage[]; inputTokenBound: number; removedMessages: number }
  | { status: "too_large" | "unavailable" };

export async function trimGroqConversation(
  instructions: string,
  messages: readonly GroqMessage[],
  ceiling: number,
  verifiedBound?: GroqVerifiedInputBound,
): Promise<GroqPreflightResult> {
  if (typeof instructions !== "string" || !instructions || !Array.isArray(messages) ||
    messages.length === 0 || messages.length > 12 ||
    messages.some((message) => !message || (message.role !== "user" && message.role !== "assistant") || typeof message.content !== "string") ||
    messages[messages.length - 1].role !== "user" ||
    !Number.isSafeInteger(ceiling) || ceiling <= 0 || !verifiedBound) {
    return { status: "unavailable" };
  }

  // Start at user messages so removing a turn never leaves an assistant reply
  // as the first surviving conversation message. Never trim the final message.
  for (let start = 0; start < messages.length; start++) {
    if (messages[start].role !== "user") continue;
    const retained = messages.slice(start);
    let bound: number;
    try {
      bound = await verifiedBound({ instructions, messages: retained });
    } catch {
      return { status: "unavailable" };
    }
    if (!Number.isSafeInteger(bound) || bound <= 0) return { status: "unavailable" };
    if (bound <= ceiling) {
      return { status: "allowed", messages: retained, inputTokenBound: bound, removedMessages: start };
    }
  }
  return { status: "too_large" };
}
