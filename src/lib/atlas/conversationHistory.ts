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
    if (message.role !== "assistant") return message;
    // Keep full answers on screen. The transport limits each context message to 2,000 characters.
    const content = splitAtlasExperience(message.content).state === "none"
      ? message.content : atlasExperiencePlainText(message.content);
    return { ...message, content: content.slice(0, 2000) };
  });
}
