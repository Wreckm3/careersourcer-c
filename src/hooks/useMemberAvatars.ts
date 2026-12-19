import { useEffect, useState } from "react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { AVATAR_BUCKET, avatarPath } from "@/lib/profile/avatarImage";

export type AvatarMap = Readonly<Record<string, string>>;

/** Private downloads; no public or signed URLs are stored in profile rows. */
export function useMemberAvatars(userId: string, memberIds: string[], scope: string, revision = 0): AvatarMap {
  const ids = userId ? [...new Set([userId, ...memberIds])].sort().join(",") : "";
  const [focusRevision, setFocusRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setFocusRevision(value => value + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const key = `${userId}:${scope}:${ids}:${revision}:${focusRevision}`;
  const [state, setState] = useState<{ key: string; urls: AvatarMap }>({ key: "", urls: {} });

  useEffect(() => {
    let active = true;
    const urls: Record<string, string> = {};
    if (ids) void Promise.all(ids.split(",").map(async id => {
      try {
        const { data, error } = await supabase.storage.from(AVATAR_BUCKET).download(avatarPath(id));
        if (active && data && !error && data.type === "image/jpeg") {
          urls[id] = URL.createObjectURL(data);
        }
      } catch { /* Missing or inaccessible avatars use initials. */ }
    })).then(() => {
      if (active) setState({ key, urls });
    });
    return () => {
      active = false;
      Object.values(urls).forEach(url => URL.revokeObjectURL(url));
    };
  }, [ids, key]);

  return state.key === key ? state.urls : {};
}
