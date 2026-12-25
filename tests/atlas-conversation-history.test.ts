import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createAtlasConversationHistoryGuard,
  createAtlasConversationHistoryService,
  type AtlasConversationHistoryBackend,
  type AtlasConversationRole,
  type AtlasLegacyMessage,
  type AtlasSavedConversation,
  type AtlasSavedMessage,
} from "../src/lib/atlas/conversationHistory";

class MemoryHistoryBackend implements AtlasConversationHistoryBackend {
  conversations = new Map<string, AtlasSavedConversation & { user_id: string; legacy_source?: string }>();
  messages: AtlasSavedMessage[] = [];
  listeners = new Map<string, Set<() => void>>();
  failNextAppend = false;
  clock = Date.now();

  timestamp() {
    this.clock++;
    return new Date(this.clock).toISOString();
  }

  async listConversations(userId: string) {
    return [...this.conversations.values()]
      .filter((conversation) => conversation.user_id === userId)
      .sort((left, right) => right.updated_at.localeCompare(left.updated_at))
      .map(({ id, title, created_at, updated_at }) => ({ id, title, created_at, updated_at }));
  }

  async loadMessages(userId: string, conversationId: string) {
    return this.messages
      .filter((message) => message.user_id === userId && message.conversation_id === conversationId)
      .sort((left, right) => left.created_at.localeCompare(right.created_at));
  }

  async createConversation(userId: string, id: string, title: string) {
    const existing = this.conversations.get(id);
    if (existing && existing.user_id !== userId) throw new Error("duplicate");
    const now = this.timestamp();
    const conversation = existing ?? { id, user_id: userId, title, created_at: now, updated_at: now };
    this.conversations.set(id, conversation);
    return { id, title: conversation.title, created_at: conversation.created_at, updated_at: conversation.updated_at };
  }

  async appendMessage(userId: string, conversationId: string, role: AtlasConversationRole, content: string, idempotencyKey: string) {
    if (this.failNextAppend) {
      this.failNextAppend = false;
      throw new Error("temporary save failure");
    }
    const conversation = this.conversations.get(conversationId);
    if (!conversation || conversation.user_id !== userId) throw new Error("not found");
    const duplicate = this.messages.find((message) => message.conversation_id === conversationId && message.idempotency_key === idempotencyKey);
    if (duplicate && (duplicate.role !== role || duplicate.content !== content)) {
      throw new Error("ATLAS_IDEMPOTENCY_PAYLOAD_CONFLICT");
    }
    if (!duplicate) {
      this.messages.push({
        id: `message-${this.messages.length}`,
        conversation_id: conversationId,
        user_id: userId,
        role,
        content,
        idempotency_key: idempotencyKey,
        created_at: this.timestamp(),
      });
    }
    conversation.updated_at = this.timestamp();
    this.emit(userId);
  }

  async updateConversation(userId: string, conversationId: string, title: string) {
    const conversation = this.conversations.get(conversationId);
    if (!conversation || conversation.user_id !== userId) throw new Error("not found");
    conversation.title = title;
    conversation.updated_at = this.timestamp();
    return { id: conversation.id, title, created_at: conversation.created_at, updated_at: conversation.updated_at };
  }

  async deleteConversation(userId: string, conversationId: string) {
    if (this.conversations.get(conversationId)?.user_id !== userId) throw new Error("not found");
    this.conversations.delete(conversationId);
    this.messages = this.messages.filter((message) => message.conversation_id !== conversationId);
    this.emit(userId);
  }

  async searchMessages(userId: string, query: string) {
    return [...new Set(this.messages
      .filter((message) => message.user_id === userId && message.content.toLowerCase().includes(query.toLowerCase()))
      .map((message) => message.conversation_id))];
  }

  async importLegacySnapshot(userId: string, messages: AtlasLegacyMessage[]) {
    const existing = [...this.conversations.values()].find((conversation) =>
      conversation.user_id === userId && conversation.legacy_source === "legacy",
    );
    if (existing) return existing.id;
    if ([...this.conversations.values()].some((conversation) => conversation.user_id === userId)) return null;
    const id = `legacy-${userId}`;
    const now = this.timestamp();
    this.conversations.set(id, {
      id, user_id: userId, title: "Imported legacy Atlas history",
      created_at: now, updated_at: now, legacy_source: "legacy",
    });
    for (const message of messages) {
      await this.appendMessage(userId, id, message.role, message.content, message.idempotency_key);
    }
    return id;
  }

  subscribe(userId: string, onChange: () => void) {
    const callbacks = this.listeners.get(userId) ?? new Set<() => void>();
    callbacks.add(onChange);
    this.listeners.set(userId, callbacks);
    return () => callbacks.delete(onChange);
  }

  emit(userId: string) {
    this.listeners.get(userId)?.forEach((listener) => listener());
  }
}

test("Atlas history is account-scoped, ordered, idempotent, and preserves old conversations", async () => {
  const backend = new MemoryHistoryBackend();
  const history = createAtlasConversationHistoryService(backend);
  const first = await history.createConversation("learner-a", "First", "conversation-a");
  await history.appendMessage("learner-a", first.id, "user", "first", "prompt-1");
  await history.appendMessage("learner-a", first.id, "assistant", "second", "reply-2");
  await history.appendMessage("learner-a", first.id, "user", "first", "prompt-1");

  const second = await history.createConversation("learner-a", "Second", "conversation-b");
  assert.deepEqual((await history.listConversations("learner-a")).map(({ id }) => id), [second.id, first.id]);
  assert.deepEqual((await history.loadMessages("learner-a", first.id)).map(({ content }) => content), ["first", "second"]);
  assert.deepEqual(await history.listConversations("learner-b"), []);
  assert.deepEqual(await history.loadMessages("learner-b", first.id), []);
  assert.equal(backend.messages.length, 2);
  assert.deepEqual(await history.searchMessages("learner-a", "second"), [first.id]);
  const renamed = await history.updateConversation("learner-a", first.id, "Renamed first");
  assert.equal(renamed.title, "Renamed first");

  await history.deleteConversation("learner-a", second.id);
  assert.deepEqual((await history.listConversations("learner-a")).map(({ id }) => id), [first.id]);
});

test("a failed history save can be retried with the same idempotency key", async () => {
  const backend = new MemoryHistoryBackend();
  const history = createAtlasConversationHistoryService(backend);
  const conversation = await history.createConversation("learner-a", "Retry me", "conversation-a");
  backend.failNextAppend = true;
  await assert.rejects(history.appendMessage("learner-a", conversation.id, "user", "Keep this prompt", "stable-key"), /temporary save failure/);
  await history.appendMessage("learner-a", conversation.id, "user", "Keep this prompt", "stable-key");
  await history.appendMessage("learner-a", conversation.id, "user", "Keep this prompt", "stable-key");
  assert.equal((await history.loadMessages("learner-a", conversation.id)).length, 1);
});

test("reusing an idempotency key for different content is rejected", async () => {
  const backend = new MemoryHistoryBackend();
  const history = createAtlasConversationHistoryService(backend);
  const conversation = await history.createConversation("learner-a", "Conflict", "conversation-a");
  await history.appendMessage("learner-a", conversation.id, "user", "Original", "stable-key");
  await assert.rejects(
    history.appendMessage("learner-a", conversation.id, "user", "Different", "stable-key"),
    /ATLAS_IDEMPOTENCY_PAYLOAD_CONFLICT/,
  );
  assert.equal((await history.loadMessages("learner-a", conversation.id))[0].content, "Original");
});

test("history subscriptions synchronize changes and stop after unsubscribe", async () => {
  const backend = new MemoryHistoryBackend();
  const history = createAtlasConversationHistoryService(backend);
  const conversation = await history.createConversation("learner-a", "Live", "conversation-a");
  let changes = 0;
  const unsubscribe = history.subscribe("learner-a", () => { changes++; }, () => {});
  await history.appendMessage("learner-a", conversation.id, "user", "cross-device update", "live-1");
  assert.equal(changes, 1);
  unsubscribe();
  await history.appendMessage("learner-a", conversation.id, "assistant", "reply", "live-2");
  assert.equal(changes, 1);
});

test("legacy snapshot migration is labelled, idempotent, and does not override saved history", async () => {
  const backend = new MemoryHistoryBackend();
  const history = createAtlasConversationHistoryService(backend);
  const snapshot = [
    { role: "user" as const, content: "Old prompt" },
    { role: "assistant" as const, content: "Old reply" },
  ];
  const firstId = await history.importLegacySnapshot("learner-a", snapshot);
  const secondId = await history.importLegacySnapshot("learner-a", snapshot);
  assert.equal(firstId, secondId);
  assert.equal((await history.listConversations("learner-a"))[0].title, "Imported legacy Atlas history");
  assert.equal((await history.loadMessages("learner-a", firstId!)).length, 2);

  await history.createConversation("learner-b", "Already has history", "existing");
  assert.equal(await history.importLegacySnapshot("learner-b", snapshot), null);
});

test("account changes invalidate pending history reads", () => {
  const guard = createAtlasConversationHistoryGuard();
  guard.activate("learner-a");
  const isCurrent = guard.capture("learner-a");
  assert.equal(isCurrent(), true);
  guard.activate("learner-b");
  assert.equal(isCurrent(), false);
});
