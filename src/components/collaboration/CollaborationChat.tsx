import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, MessageSquare, Paperclip, Send, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { MemberAvatar } from "@/components/career/MemberAvatar";
import type { AvatarMap } from "@/hooks/useMemberAvatars";
import { requestTeamAtlasReply, isTeamAtlasMention } from "@/lib/atlas/teamChat";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { AtlasTeamBrief } from "@/components/atlas/AtlasTeamBrief";
import type { loadTeamProjectWorkspace } from "@/lib/collaboration/workspaces";

type ProjectData = Awaited<ReturnType<typeof loadTeamProjectWorkspace>>;

type CollaborationChatProps = {
  active: boolean;
  atlasEnabledAt: string | null;
  atlasOwner: boolean;
  projectName: string;
  data: ProjectData;
  userId: string;
  label: (userId: string) => string;
  avatars?: AvatarMap;
  busy: boolean;
  onOpenFiles: () => void;
  onSendMessage: (body: string) => Promise<unknown>;
  onAction: (action: () => Promise<unknown>, success: string) => Promise<boolean>;
};

/** Conversation presentation only: messages and private files remain scoped by the workspace loader. */
export function CollaborationChat({ active, atlasEnabledAt, atlasOwner, projectName, data, userId, label, avatars = {}, busy, onOpenFiles, onSendMessage, onAction }: CollaborationChatProps) {
  const [message, setMessage] = useState("");
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const atlasPending = useRef(false);
  const [askingAtlas, setAskingAtlas] = useState(false);
  const replied = new Set(data.messages.flatMap(item => item.atlas_reply_to ? [item.atlas_reply_to] : []));
  const askAtlas = async (messageId: string) => {
    if (atlasPending.current || busy) return;
    atlasPending.current = true; setAskingAtlas(true);
    try { await onAction(() => requestTeamAtlasReply(messageId), "Atlas reply posted to the team"); }
    finally { atlasPending.current = false; setAskingAtlas(false); }
  };
  const toggleAtlas = () => {
    const enabled = !atlasEnabledAt;
    void onAction(async () => {
      const {data:confirmed,error} = await supabase.rpc("set_team_atlas_enabled",{_project_id:data.scope.projectId,_enabled:enabled});
      if (error || confirmed !== enabled) throw new Error(error?.message ?? "Atlas setting was not confirmed.");
    },enabled ? "Atlas enabled for this project" : "Atlas disabled for this project");
  };
  const lastMessageId = data.messages[data.messages.length - 1]?.id;

  useEffect(() => {
    if (active && chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [active, lastMessageId]);

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = message;
    if (!body.trim() || busy) return;
    void onAction(() => onSendMessage(body), "Message sent").then((success) => {
      if (success) setMessage((current) => current === body ? "" : current);
    });
  };

  return <section hidden={!active} aria-label="Project group chat" className={active ? "flex min-h-0 min-w-0 flex-1 flex-col" : "hidden"}>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <details className="shrink-0 border-b border-border px-3 py-2 sm:px-5">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground"><Sparkles className="h-4 w-4 text-primary"/> Atlas for Teams <span className={atlasEnabledAt ? "text-primary" : "text-muted-foreground"}>{atlasEnabledAt ? "· On" : "· Off"}</span></span>
          <span className="inline-flex items-center gap-1">Settings <ChevronDown className="h-3.5 w-3.5" /></span>
        </summary>
        <p className="mt-2 text-xs text-muted-foreground">{atlasEnabledAt ? "Post @Atlas followed by a question, then select Ask Atlas on your message. This uses your own Pro credits. Atlas uses this project's details, tasks, milestones and up to eight recent messages since opt-in; not personal mentorship. Do not share secrets." : "The project owner can opt in to AI processing of project details, tasks, milestones and new chat messages. Previous chat history is excluded."}</p>
        {atlasOwner && <button type="button" disabled={busy || askingAtlas} onClick={toggleAtlas} className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-50">{atlasEnabledAt ? "Disable Atlas" : "Enable Atlas"}</button>}
      </details>
      <div ref={chatScrollRef} role="log" aria-label="Messages" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
        {data.messages.map((item, index) => {
          const previous = data.messages[index - 1];
          const day = new Date(item.created_at).toLocaleDateString();
          const newDay = !previous || new Date(previous.created_at).toLocaleDateString() !== day;
          const isAtlas = Boolean(item.atlas_reply_to);
          const grouped = !newDay && previous?.author_id === item.author_id && Boolean(previous?.atlas_reply_to) === isAtlas;
          const author = isAtlas ? "Atlas" : item.author_id === userId ? "You" : label(item.author_id);
          const canAsk = !!atlasEnabledAt && !isAtlas && item.author_id === userId && !replied.has(item.id) &&
            Date.parse(item.created_at) >= Date.parse(atlasEnabledAt) && isTeamAtlasMention(item.body);
          return <div key={item.id}>
            {newDay && <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><time dateTime={item.created_at}>{day}</time><span className="h-px flex-1 bg-border" /></div>}
            <article className={`flex min-w-0 gap-3 rounded-md px-1 hover:bg-muted/30 ${grouped ? "py-0.5" : "pt-3 pb-0.5"}`}>
              <div className={`shrink-0 ${grouped ? "invisible" : ""}`}>
                {isAtlas ? <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full bg-primary/15 text-primary"><Sparkles className="h-5 w-5"/></span> : <MemberAvatar label={author} src={avatars[item.author_id]} />}
              </div>
              <div className="min-w-0 flex-1">
                {!grouped && <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-sm font-semibold">{author}</span>{isAtlas && <span className="rounded bg-primary/10 px-1.5 text-xs font-semibold text-primary">AI mentor</span>}<time dateTime={item.created_at} className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>}
                {isAtlas ? <div className="prose prose-sm max-w-none break-words text-foreground prose-headings:text-foreground prose-p:my-2 prose-strong:text-foreground prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-pre:overflow-x-auto prose-pre:bg-muted prose-pre:text-foreground [overflow-wrap:anywhere]">
                  <ReactMarkdown skipHtml allowedElements={["p", "strong", "em", "ul", "ol", "li", "blockquote", "pre", "code", "h1", "h2", "h3", "h4", "hr", "br", "del"]} unwrapDisallowed>{item.body}</ReactMarkdown>
                </div> : <p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">{item.body}</p>}
                {canAsk && <button type="button" disabled={busy || askingAtlas} onClick={() => void askAtlas(item.id)} className="my-1 inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-2.5 py-1.5 text-xs font-semibold text-primary disabled:opacity-50"><Sparkles className="h-3.5 w-3.5"/>{askingAtlas ? "Atlas is working…" : "Ask Atlas · your Pro credits"}</button>}
              </div>
            </article>
          </div>;
        })}
        {!data.messages.length && <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 text-center text-muted-foreground"><MessageSquare className="h-8 w-8" /><p className="text-sm font-medium">Start the conversation.</p><p className="text-xs">Share an idea or a project update.</p></div>}
      </div>
      {import.meta.env.VITE_ATLAS_TEAM_BRIEF_ENABLED === "true" && <details className="shrink-0 px-4 pb-2 sm:px-6">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Atlas team brief</summary>
        <div className="mt-3"><AtlasTeamBrief scope={data.scope} tasks={data.tasks} canUseDraft={!busy && !message.trim()} onUseDraft={(draft) => setMessage((current) => current.trim() ? current : draft)} /></div>
      </details>}
      <form onSubmit={send} className="flex shrink-0 items-end gap-2 border-t border-border px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <button type="button" onClick={onOpenFiles} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Shared files" title="Shared files"><Paperclip className="h-4 w-4" /></button>
        {atlasEnabledAt && <button type="button" disabled={busy || askingAtlas} aria-label="Mention Atlas" title="Mention Atlas" onClick={() => setMessage(current => /^\s*@atlas(?:\s|$)/i.test(current) ? current : ('@Atlas ' + current).slice(0,4000))} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-primary/30 text-primary disabled:opacity-50"><Sparkles className="h-4 w-4"/></button>}
        <textarea className="min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" rows={1} maxLength={4000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={`Message ${projectName}...`} aria-label="Message your team" required />
        <button disabled={busy || !message.trim()} aria-label="Send message" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  </section>;
}
