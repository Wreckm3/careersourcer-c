import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessageSquare, Paperclip, Send } from "lucide-react";
import { AtlasTeamBrief } from "@/components/atlas/AtlasTeamBrief";
import type { loadTeamProjectWorkspace } from "@/lib/collaboration/workspaces";

type ProjectData = Awaited<ReturnType<typeof loadTeamProjectWorkspace>>;

type CollaborationChatProps = {
  active: boolean;
  projectName: string;
  data: ProjectData;
  userId: string;
  label: (userId: string) => string;
  busy: boolean;
  onOpenFiles: () => void;
  onSendMessage: (body: string) => Promise<unknown>;
  onAction: (action: () => Promise<unknown>, success: string) => Promise<boolean>;
};

/** Conversation presentation only: messages and private files remain scoped by the workspace loader. */
export function CollaborationChat({ active, projectName, data, userId, label, busy, onOpenFiles, onSendMessage, onAction }: CollaborationChatProps) {
  const [message, setMessage] = useState("");
  const chatScrollRef = useRef<HTMLDivElement>(null);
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
    <div className="flex min-h-[280px] min-w-0 flex-1 flex-col">
      <div ref={chatScrollRef} role="log" aria-label="Messages" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
        {data.messages.map((item, index) => {
          const previous = data.messages[index - 1];
          const day = new Date(item.created_at).toLocaleDateString();
          const newDay = !previous || new Date(previous.created_at).toLocaleDateString() !== day;
          const grouped = !newDay && previous?.author_id === item.author_id;
          const author = item.author_id === userId ? "You" : label(item.author_id);
          return <div key={item.id}>
            {newDay && <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" /><time dateTime={item.created_at}>{day}</time><span className="h-px flex-1 bg-border" /></div>}
            <article className={`flex min-w-0 gap-3 rounded-md px-1 hover:bg-muted/30 ${grouped ? "py-0.5" : "pt-3 pb-0.5"}`}>
              <div aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary ${grouped ? "invisible" : ""}`}>
                {author.replace(/^@/, "").slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                {!grouped && <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-sm font-semibold">{author}</span><time dateTime={item.created_at} className="text-xs text-muted-foreground">{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>}
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">{item.body}</p>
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
        <textarea className="min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40" rows={1} maxLength={4000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={`Message ${projectName}...`} aria-label="Message your team" required />
        <button disabled={busy || !message.trim()} aria-label="Send message" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  </section>;
}
