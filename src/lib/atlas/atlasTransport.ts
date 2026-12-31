import { supabase } from "@/integrations/supabase/client";
import type { AtlasTextAttachment } from "../../../supabase/functions/_shared/atlas/attachments";
import type { AtlasVisualReference } from "../../../supabase/functions/_shared/atlas/vision";
import type { AtlasTurnPlan } from "./types";
import type { MentorStyle } from "./mentorStyle";
import { mergeAtlasText, parseAtlasSseFrame, requireAtlasAnswer } from "./sse";

const ATLAS_ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/atlas`;

export interface AtlasStreamResult {
  answer: string;
}

type AtlasTransportRequest = Pick<AtlasTurnPlan["request"], "messages" | "lessonContext"> & {
  /** Stable for a caller retry; generated once for ordinary new turns. */
  requestId?: string;
  feature?: "mentorship";
  mentorStyle?: MentorStyle;
  teamTaskId?: string;
  experienceV1?: true;
  textAttachments?: AtlasTextAttachment[];
  visualReference?: AtlasVisualReference;
};

export async function streamAtlasResponse(
  request: AtlasTransportRequest,
  onDelta: (answer: string) => void,
  expectedAttachmentUserId?: string,
): Promise<AtlasStreamResult> {
  const requestId = request.requestId ?? crypto.randomUUID();
  const { data: sessionData } = await supabase.auth.getSession();
  if ((request.textAttachments || request.visualReference) && (!expectedAttachmentUserId || sessionData.session?.user.id !== expectedAttachmentUserId)) throw new Error("Account changed. Reattach your files in the current account.");
  const res = await fetch(ATLAS_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${sessionData.session?.access_token ?? ""}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ ...request, requestId }),
  });

  if (!res.ok || !res.body) {
    const payload = await res.json().catch(() => ({}));
    const message = typeof payload.error === "string" ? payload.error : "Atlas could not answer that.";
    const error = new Error(message);
    Object.assign(error, { upgrade: !!payload.upgrade });
    throw error;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let completed = false;
  let interrupted = false;

  const processFrames = (complete = false) => {
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = complete ? "" : frames.pop() ?? "";

    for (const frame of frames) {
      const update = parseAtlasSseFrame(frame);
      if (!update) continue;
      if (update.error) throw new Error(update.error);
      interrupted ||= Boolean(update.interrupted);
      completed ||= Boolean(update.completed);
      const next = mergeAtlasText(answer, update);
      if (next !== answer) {
        answer = next;
        onDelta(answer);
      }
    }
  };

  try {
    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch {
        throw new Error("Atlas response ended before completion. Please try again.");
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      processFrames();
    }
  } finally {
    reader.releaseLock();
  }

  buffer += decoder.decode();
  processFrames(true);
  return { answer: requireAtlasAnswer(answer, completed && !interrupted) };
}

export function streamAtlasTeamRecommendation(
  taskId: string,
  onDelta: (answer: string) => void,
) {
  return streamAtlasResponse({
    requestId: crypto.randomUUID(),
    messages: [{ role: "user", content: "Recommend a practical learning exercise for my assigned team task." }],
    lessonContext: null,
    feature: "mentorship",
    teamTaskId: taskId,
  }, onDelta);
}
