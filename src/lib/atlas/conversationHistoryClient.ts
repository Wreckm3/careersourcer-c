import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import type { Json } from "@/integrations/supabase/types";
import {
  createAtlasConversationHistoryService,
  type AtlasConversationHistoryBackend,
  type AtlasLegacyMessage,
  type AtlasSavedConversation,
  type AtlasSavedMessage,
} from "./conversationHistory";
import { createAtlasConversationOutbox } from "./conversationOutbox";

const outbox = createAtlasConversationOutbox();

export function createSupabaseAtlasConversationHistoryBackend(): AtlasConversationHistoryBackend {
  return {
    async listConversations(userId) {
      const conversations: AtlasSavedConversation[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from("atlas_conversations")
          .select("id,title,created_at,updated_at")
          .eq("user_id", userId)
          .order("updated_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + 999);
        if (error) throw error;
        conversations.push(...data);
        if (data.length < 1000) return conversations;
      }
    },

    async loadMessages(userId, conversationId) {
      const messages: AtlasSavedMessage[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from("atlas_conversation_messages")
          .select("id,conversation_id,user_id,role,content,idempotency_key,created_at")
          .eq("user_id", userId)
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + 999);
        if (error) throw error;
        messages.push(...data);
        if (data.length < 1000) return messages;
      }
    },

    async createConversation(userId, id, title) {
      const { data, error } = await supabase
        .from("atlas_conversations")
        .upsert({ id, user_id: userId, title: title.trim().slice(0, 160) || "New conversation" }, { onConflict: "id" })
        .select("id,title,created_at,updated_at")
        .single();
      if (error) throw error;
      return data;
    },

    async appendMessage(userId, conversationId, role, content, idempotencyKey) {
      // Queue before the request: a crash after send but before acknowledgement
      // becomes a safe server-reconciled retry rather than a lost transcript.
      let queued = true;
      try { await outbox.put({ userId, conversationId, role, content, idempotencyKey }); } catch { queued = false; }
      const { error } = await supabase.rpc("append_atlas_conversation_message", {
        _conversation_id: conversationId,
        _role: role,
        _content: content,
        _idempotency_key: idempotencyKey,
      });
      if (error) throw error;
      if (queued) await outbox.remove({ userId, conversationId, idempotencyKey });
    },

    async updateConversation(userId, conversationId, title) {
      const { data, error } = await supabase
        .from("atlas_conversations")
        .update({ title: title.trim().slice(0, 160) || "New conversation" })
        .eq("id", conversationId)
        .eq("user_id", userId)
        .select("id,title,created_at,updated_at")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The conversation is no longer available for this account.");
      return data;
    },

    async deleteConversation(userId, conversationId) {
      const { data, error } = await supabase
        .from("atlas_conversations")
        .delete()
        .eq("id", conversationId)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("The conversation is no longer available for this account.");
    },

    async searchMessages(userId, query) {
      const escapedQuery = query.replace(/[\\%_]/g, (character) => `\\${character}`);
      const matches = new Set<string>();
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from("atlas_conversation_messages")
          .select("conversation_id")
          .eq("user_id", userId)
          .ilike("content", `%${escapedQuery}%`)
          .range(offset, offset + 999);
        if (error) throw error;
        for (const row of data) matches.add(row.conversation_id);
        if (data.length < 1000) return [...matches];
      }
    },

    async importLegacySnapshot(userId, messages: AtlasLegacyMessage[]) {
      const payload: Json = messages.map(({ role, content, idempotency_key }) => ({
        role, content, idempotency_key,
      }));
      const { data, error } = await supabase.rpc("import_atlas_legacy_conversation", {
        _user_id: userId,
        _messages: payload,
      });
      if (error) throw error;
      return data;
    },

    subscribe(userId, onChange, onError) {
      const channel = supabase
        .channel(`atlas-history:${userId}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "atlas_conversations",
          filter: `user_id=eq.${userId}`,
        }, onChange)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "atlas_conversation_messages",
          filter: `user_id=eq.${userId}`,
        }, onChange)
        .subscribe((status) => {
          // A successful re-subscription can follow missed Postgres events.
          // Refresh from the server rather than treating realtime as truth.
          if (status === "SUBSCRIBED") onChange();
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            onError(new Error("Live conversation sync is unavailable. Changes will appear after refreshing history."));
          }
        });
      return () => { void supabase.removeChannel(channel); };
    },
  };
}

/** Replays only the authenticated account's durable writes. Server idempotency
 * reconciles requests that reached the database before the browser crashed. */
export async function recoverAtlasConversationOutbox(userId: string): Promise<number> {
  const recover = async () => {
    const pending = await outbox.list(userId);
    let recovered = 0;
    for (const message of pending) {
      if (message.nextAttemptAt > Date.now() || message.attempts >= 8) continue;
      try {
        const { error } = await supabase.rpc("append_atlas_conversation_message", {
          _conversation_id: message.conversationId,
          _role: message.role,
          _content: message.content,
          _idempotency_key: message.idempotencyKey,
        });
        if (error) throw error;
        await outbox.remove(message);
        recovered++;
      } catch {
        await outbox.defer(message);
      }
    }
    return recovered;
  };
  // Coordinate recovery across browser tabs. The server also makes duplicate
  // attempts safe, but the lock avoids competing retry/backoff updates.
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(`atlas-conversation-outbox:${userId}`, recover);
  }
  return recover();
}

export const atlasConversationHistory = createAtlasConversationHistoryService(
  createSupabaseAtlasConversationHistoryBackend(),
);
