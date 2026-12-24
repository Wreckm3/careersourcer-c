import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import type { Json } from "@/integrations/supabase/types";
import {
  createAtlasConversationHistoryService,
  type AtlasConversationHistoryBackend,
  type AtlasLegacyMessage,
  type AtlasSavedConversation,
  type AtlasSavedMessage,
} from "./conversationHistory";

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
      const { error } = await supabase
        .from("atlas_conversation_messages")
        .upsert({
          id: crypto.randomUUID(),
          conversation_id: conversationId,
          user_id: userId,
          role,
          content,
          idempotency_key: idempotencyKey,
        }, { onConflict: "conversation_id,idempotency_key", ignoreDuplicates: true });
      if (error) throw error;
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
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            onError(new Error("Live conversation sync is unavailable. Changes will appear after refreshing history."));
          }
        });
      return () => { void supabase.removeChannel(channel); };
    },
  };
}

export const atlasConversationHistory = createAtlasConversationHistoryService(
  createSupabaseAtlasConversationHistoryBackend(),
);
