import type { AtlasConversationMessage } from "./types";
import { atlasExperiencePlainText, splitAtlasExperience } from "./experience";

export const MAX_ATLAS_REQUEST_MESSAGES = 12;

/**
 * Keeps the UI's complete local history while constraining only the messages
 * sent to the Edge Function. The function validates the same limit server-side.
 */
export function limitAtlasRequestMessages(
  messages: AtlasConversationMessage[],
): AtlasConversationMessage[] {
  return messages.slice(-MAX_ATLAS_REQUEST_MESSAGES).map(message => {
    if (message.role !== "assistant" || splitAtlasExperience(message.content).state === "none") return message;
    return { ...message, content: atlasExperiencePlainText(message.content).slice(0, 2000) };
  });
}
