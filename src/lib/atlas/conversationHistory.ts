import type { AtlasConversationMessage } from "./types";
import { atlasExperiencePlainText, splitAtlasExperience } from "./experience";

export const MAX_ATLAS_REQUEST_MESSAGES = 12;

export type AtlasConversationRole = "user" | "assistant";

export interface AtlasSavedConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AtlasSavedMessage {
  id: string;
  conversation_id: string;
  user_id: string;
  role: AtlasConversationRole;
  content: string;
  idempotency_key: string;
  created_at: string;
}

export interface AtlasLegacyMessage {
  role: AtlasConversationRole;
  content: string;
  idempotency_key: string;
}

export interface AtlasConversationHistoryBackend {
  listConversations(userId: string): Promise<AtlasSavedConversation[]>;
  loadMessages(userId: string, conversationId: string): Promise<AtlasSavedMessage[]>;
  createConversation(userId: string, id: string, title: string): Promise<AtlasSavedConversation>;
  appendMessage(userId: string, conversationId: string, role: AtlasConversationRole, content: string, idempotencyKey: string): Promise<void>;
  updateConversation(userId: string, conversationId: string, title: string): Promise<AtlasSavedConversation>;
  deleteConversation(userId: string, conversationId: string): Promise<void>;
  searchMessages(userId: string, query: string): Promise<string[]>;
  importLegacySnapshot(userId: string, messages: AtlasLegacyMessage[]): Promise<string | null>;
  subscribe(userId: string, onChange: () => void, onError: (error: Error) => void): () => void;
}

export function createAtlasConversationHistoryService(backend: AtlasConversationHistoryBackend) {
  return {
    listConversations(userId: string) {
      return backend.listConversations(userId);
    },
    loadMessages(userId: string, conversationId: string) {
      return backend.loadMessages(userId, conversationId);
    },
    createConversation(userId: string, title: string, id: string = crypto.randomUUID()) {
      return backend.createConversation(userId, id, title);
    },
    appendMessage(
      userId: string,
      conversationId: string,
      role: AtlasConversationRole,
      content: string,
      idempotencyKey: string,
    ) {
      return backend.appendMessage(userId, conversationId, role, content, idempotencyKey);
    },
    updateConversation(userId: string, conversationId: string, title: string) {
      return backend.updateConversation(userId, conversationId, title);
    },
    deleteConversation(userId: string, conversationId: string) {
      return backend.deleteConversation(userId, conversationId);
    },
    searchMessages(userId: string, query: string) {
      return backend.searchMessages(userId, query);
    },
    subscribe(userId: string, onChange: () => void, onError: (error: Error) => void) {
      return backend.subscribe(userId, onChange, onError);
    },
    async importLegacySnapshot(userId: string, messages: { role: AtlasConversationRole; content: string }[]) {
      const legacyMessages = messages.slice(0, 16).map((message, index) => ({
        ...message,
        idempotency_key: `legacy-recent-${index}`,
      }));
      if (legacyMessages.length === 0) return null;
      return backend.importLegacySnapshot(userId, legacyMessages);
    },
  };
}

export function createAtlasConversationHistoryGuard() {
  let userId: string | null = null;
  let revision = 0;
  return {
    activate(nextUserId: string | null) {
      userId = nextUserId;
      revision++;
    },
    capture(expectedUserId: string) {
      const ticket = revision;
      return () => userId === expectedUserId && revision === ticket;
    },
  };
}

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
