import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";

// AtlasWorkspace remounts per account. Keep unsynced text in that workspace
// only, and serialize requests so a slow initial read cannot undo a submission.
export function useAtlasRecentPrompts(userId: string | undefined, drawerOpen: boolean) {
  const [prompts, setPrompts] = useState<string[]>([]);
  const [unsaved, setUnsaved] = useState<string[]>([]);
  const [syncFailed, setSyncFailed] = useState(false);
  const pending = useRef<string[]>([]);
  const queue = useRef(Promise.resolve());

  const sync = useCallback((input?: string) => {
    if (!userId) return;
    const prompt = input?.trim();
    if (prompt) {
      pending.current = [...pending.current.filter(item => item !== prompt), prompt].slice(-50);
      setUnsaved([...pending.current].reverse());
    }
    queue.current = queue.current.then(async () => {
      do {
        const next = pending.current[0];
        const { data, error } = await supabase.rpc("atlas_recent_prompts", {
          _user_id: userId, _prompt: next ?? null,
        });
        if (error || !data) throw new Error("History unavailable");
        if (next && pending.current[0] === next) {
          pending.current.shift();
          setUnsaved([...pending.current].reverse());
        }
        setPrompts(data);
      } while (pending.current.length);
      setSyncFailed(false);
    }).catch(() => setSyncFailed(true));
  }, [userId]);

  useEffect(() => {
    const refresh = () => sync();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [sync]);

  useEffect(() => {
    if (drawerOpen) sync();
  }, [drawerOpen, sync]);

  return { prompts: [...unsaved, ...prompts], syncFailed, sync };
}
