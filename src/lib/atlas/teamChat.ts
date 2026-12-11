import { supabase } from "@/integrations/supabase/client";

export const isTeamAtlasMention = (body: string) => body.length <= 2000 && /^\s*@atlas\s+\S/i.test(body);

/** Explicitly initiated by the author of an already-saved @Atlas message. */
export async function requestTeamAtlasReply(messageId: string): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Sign in again before asking Atlas.");
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/atlas`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ requestId: messageId, teamProjectMessageId: messageId, feature: "mentorship", lessonContext: null,
      messages: [{role:"user",content:"Answer my saved team mention."}] }),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || typeof result?.replyId !== "string") {
    throw new Error(typeof result?.error === "string" ? result.error : "Atlas reply was not confirmed. Refresh the group and check your request status before posting a new mention.");
  }
  return result.replyId;
}
