import { encode, encodeChat } from "npm:gpt-tokenizer@4.1.2/model/gpt-oss-120b";
import {
  groqChatInputTokenBound,
  type AtlasGroqStructuredOutput,
} from "./provider.ts";
import type { GroqMessage } from "./groqPreflight.ts";

export function verifiedGroqChatInputBound(request: {
  instructions: string;
  messages: readonly GroqMessage[];
  structuredOutput?: AtlasGroqStructuredOutput;
}): number {
  return groqChatInputTokenBound(
    request,
    (messages) => encodeChat(messages).length,
    (schema) => encode(schema).length,
  );
}
