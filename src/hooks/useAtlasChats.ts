import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseWithLocalTypes as db } from "@/integrations/supabase/migrationClient";
import type { AtlasConversationMessage } from "@/lib/atlas/types";

export type ChatSummary = { chat_id: string; title: string; turn_count: number };
type Turn = { chatId: string; requestId: string; prompt: string; answer?: string };

// PostgREST caps result sets. Read all pages in server order.
async function pages<T>(read: (start: number, end: number) => PromiseLike<{data: T[] | null; error: unknown}>) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + 99);
    if (error || !data) throw new Error("Chat history unavailable");
    rows.push(...data);
    if (data.length < 100) return rows;
  }
}

// The parent is keyed by account. Never retry another user's pending turns.
export function useAtlasChats(userId: string | undefined, drawerOpen: boolean) {
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const pending = useRef(new Map<string, Turn>());
  const queue = useRef(Promise.resolve());

  const refresh = useCallback(() => {
    if (!userId) return;
    queue.current = queue.current.then(async () => {
      for (const [id, turn] of pending.current) {
        const { error } = await db.rpc("atlas_save_turn", {
          _user_id: userId, _chat_id: turn.chatId, _request_id: id,
          _prompt: turn.prompt, _answer: turn.answer ?? null,
        });
        if (error) throw new Error("Chat save failed");
        // A completed reply can replace the draft while its insert is in flight.
        if (pending.current.get(id) === turn) pending.current.delete(id);
      }
      const rows = await pages<ChatSummary>((start, end) =>
        db.rpc("atlas_list_chats", { _user_id: userId }).range(start, end));
      setChats(rows);
      setFailed(false);
    }).catch(() => setFailed(true)).finally(() => setLoading(false));
  }, [userId]);

  const save = useCallback((turn: Turn) => {
    pending.current.set(turn.requestId, turn);
    refresh();
  }, [refresh]);

  const open = useCallback(async (chatId: string) => {
    if (!userId) return null;
    setOpening(true);
    try {
      await queue.current;
      if ([...pending.current.values()].some(turn => turn.chatId === chatId)) {
        throw new Error("Unsaved changes");
      }
      const turns = await pages<{ prompt: string; answer: string | null }>((start, end) =>
        db.from("atlas_chat_turns").select("prompt,answer").eq("user_id", userId)
          .eq("chat_id", chatId).order("position").range(start, end));
      if (!turns.length) throw new Error("Chat unavailable");
      const messages: AtlasConversationMessage[] = [];
      for (const turn of turns) {
        messages.push({ role: "user", content: turn.prompt });
        if (turn.answer) messages.push({ role: "assistant", content: turn.answer });
      }
      return messages;
    } catch {
      setFailed(true);
      return null;
    } finally {
      setOpening(false);
    }
  }, [userId]);

  useEffect(() => {
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);

  useEffect(() => { if (drawerOpen) refresh(); }, [drawerOpen, refresh]);

  return { chats, save, refresh, open, failed, loading, opening };
}
