import { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Compass,
  Heart,
  Sparkles,
  Copy,
  FolderKanban,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  UserRound,
  Users,
  Layers,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "@/components/ui/dialog";
import { AtlasIcon } from "@/components/career/AtlasIcon";
import type { ChatSummary } from "@/hooks/useAtlasChats";
import type { AtlasConversationMessage } from "@/lib/atlas/types";
import type { AtlasWorkspacePanel } from "./workspaceTypes";

interface AtlasSidebarProps {
  collapsed: boolean;
  email: string;
  name: string;
  tier: string;
  tierLoading: boolean;
  isFounder: boolean;
  isBetaTester: boolean;
  betaExpiresAt: string | null;
  chats: ChatSummary[];
  activeChatId: string;
  chatBusy: boolean;
  loadingChats: boolean;
  onOpenChat: (id: string) => void;
  recentMessages: AtlasConversationMessage[];
  syncedPrompts: string[];
  historySyncFailed: boolean;
  onRetryHistory: () => void;
  currentMessages: AtlasConversationMessage[];
  activePanel: AtlasWorkspacePanel;
  onNewConversation: () => void;
  onToggleCollapsed: () => void;
  onOpenPanel: (panel: AtlasWorkspacePanel) => void;
  onUseMessage: (message: string) => void;
  creditStatus?: {
    available: number;
    flexible: number;
    reserve: number;
    renewalAt: string | null;
    essentialMode: boolean;
    monthlyFreeAllowance: boolean;
  };
}

export function AtlasSidebar({
  collapsed,
  email,
  name,
  tier,
  tierLoading,
  isFounder,
  isBetaTester,
  betaExpiresAt,
  chats, activeChatId, chatBusy, loadingChats, onOpenChat,
  recentMessages,
  syncedPrompts,
  historySyncFailed,
  onRetryHistory,
  currentMessages,
  activePanel,
  onNewConversation,
  onToggleCollapsed,
  onOpenPanel,
  onUseMessage,
  creditStatus,
}: AtlasSidebarProps) {
  const [showChats, setShowChats] = useState(true);
  const [search, setSearch] = useState("");
  const matchingChats = chats.filter(chat => chat.title.toLowerCase().includes(search.trim().toLowerCase()));
  const searchLabel = showChats ? "Search chat titles" : "Search recent prompts";
  const [copyStatus, setCopyStatus] = useState("");
  const prompts = useMemo(() => {
    const seen = new Set<string>();
    const local = [...recentMessages, ...currentMessages]
      .filter((message) => message.role === "user" && message.content.trim())
      .reverse();
    return [...syncedPrompts.map(content => ({ role: "user" as const, content })), ...local]
      .filter((message) => {
        const key = message.content.trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .filter((message) => message.content.toLowerCase().includes(search.trim().toLowerCase()))
      .slice(0, 50);
  }, [currentMessages, recentMessages, search, syncedPrompts]);

  const navClass = (active: boolean) =>
    `w-full justify-start ${collapsed ? "px-0" : ""} ${active ? "bg-atlas-surface text-atlas-foreground" : "text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground"}`;

  return (
    <aside
      className={`atlas-sidebar-shell flex h-full min-h-0 shrink-0 flex-col overflow-y-auto border-r border-atlas-border bg-atlas-sidebar ${collapsed ? "w-[72px]" : "w-[264px]"}`}
      aria-label="Atlas navigation"
    >
      <div className={`flex h-16 shrink-0 items-center border-b border-atlas-border ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
        <div className="flex min-w-0 items-center gap-3">
          <AtlasIcon className="h-8 w-8" />
          {!collapsed && <span className="truncate text-sm font-semibold text-atlas-foreground">Atlas</span>}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapsed}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
      </div>

      <div className={`shrink-0 py-4 ${collapsed ? "px-2" : "px-3"}`}>
        <Button
          type="button"
          disabled={chatBusy}
          onClick={onNewConversation}
          className={`h-10 w-full bg-atlas-accent text-atlas-button-foreground hover:bg-atlas-accent/90 ${collapsed ? "px-0" : "justify-start"}`}
          aria-label="New conversation"
          title={collapsed ? "New conversation" : undefined}
        >
          <Plus />
          {!collapsed && <span>New conversation</span>}
        </Button>
      </div>

      <nav className={`shrink-0 space-y-1 ${collapsed ? "px-2" : "px-3"}`} aria-label="Learning workspace">
        <Button asChild variant="ghost" className={navClass(false)} title={collapsed ? "Learning path" : undefined}>
          <Link to="/paths" aria-label="Learning path">
            <Compass />
            {!collapsed && <span>Learning path</span>}
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={navClass(activePanel === "projects")}
          onClick={() => onOpenPanel("projects")}
          title={collapsed ? "My projects" : undefined}
          aria-pressed={activePanel === "projects"}
        >
          <FolderKanban />
          {!collapsed && <span>My projects</span>}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={navClass(activePanel === "progress")}
          onClick={() => onOpenPanel("progress")}
          title={collapsed ? "My progress" : undefined}
          aria-pressed={activePanel === "progress"}
        >
          <BarChart3 />
          {!collapsed && <span>My progress</span>}
        </Button>
        <Button variant="ghost"
          className={navClass(activePanel === "learning")}
          onClick={() => onOpenPanel("learning")}
          aria-label="My learning plan">
          <Compass />
          {!collapsed && <span>My learning plan</span>}
        </Button>

        <div className="my-3 border-t border-atlas-border" />
        <Button asChild variant="ghost" className={navClass(false)} title={collapsed ? "My Journal" : undefined}>
          <Link to="/journal" aria-label="My Journal">
            <BookOpen />
            {!collapsed && <span>My Journal</span>}
          </Link>
        </Button>
        <div className="my-3 border-t border-atlas-border" />
        {!collapsed && <p className="px-2 text-[10px] uppercase tracking-wider text-atlas-muted">Collaboration</p>}

        <Button asChild variant="ghost" className={navClass(false)}>
          <Link to="/pool" aria-label="Find teammates">
            <Users />
            {!collapsed && <span>Find teammates</span>}
          </Link>
        </Button>

        <Button asChild variant="ghost" className={navClass(false)}>
          <Link to="/collaboration" aria-label="Team workspaces">
            <Layers />
            {!collapsed && <span>Team workspaces</span>}
          </Link>
        </Button>

        <div className="my-3 border-t border-atlas-border" />
        {!collapsed && <p className="px-2 text-[10px] uppercase tracking-wider text-atlas-muted">Account and support</p>}

        <Button
          asChild
          variant="ghost"
          className={navClass(false)}
          title={collapsed ? "Explore plans" : undefined}
        >
          <Link to="/pricing" aria-label="Explore plans">
            <Sparkles />
            {!collapsed && <span>Explore plans</span>}
          </Link>
        </Button>

        <Dialog>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className={navClass(false)}
              aria-label="Support CareerSourcer"
              title={collapsed ? "Support CareerSourcer" : undefined}
              onClick={() => setCopyStatus("")}
            >
              <Heart className="text-atlas-accent" />
              {!collapsed && <span>Support CareerSourcer</span>}
            </Button>
          </DialogTrigger>

          <DialogContent className="w-[calc(100%_-_2rem)] max-w-md max-h-[85dvh] overflow-y-auto rounded-2xl">
            <DialogHeader>
              <Heart className="mb-2 h-8 w-8 text-primary" />
              <DialogTitle>
                Help us keep Atlas free.
              </DialogTitle>
              <DialogDescription>
                CareerSourcer was built to give young people
                access to practical skills, career guidance
                and opportunities, regardless of their
                financial background.
              </DialogDescription>
            </DialogHeader>

            <p className="text-sm leading-6 text-muted-foreground">
              If Atlas has helped you, consider supporting
              our mission. Every contribution helps us keep
              Atlas accessible and empower more learners.
            </p>

            <div className="rounded-xl border p-4">
              <p className="text-xs text-muted-foreground">
                Founder support contact
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <a
                  href="tel:+254113661145"
                  className="text-xl font-semibold text-primary"
                >
                  0113 661 145
                </a>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText("0113661145");
                      setCopyStatus("Number copied.");
                    } catch {
                      setCopyStatus("Please copy the number manually.");
                    }
                  }}
                >
                  <Copy className="mr-1 h-4 w-4" />
                  Copy number
                </Button>
              </div>

              <p role="status" className="mt-2 text-xs">
                {copyStatus}
              </p>
            </div>

            <p className="text-xs text-muted-foreground">
              Support is entirely optional. Online payments
              are coming soon. This is a contact number,
              not a verified payment destination.
            </p>
          </DialogContent>
        </Dialog>
      </nav>

      {!collapsed && (
        <section className="mt-4 flex min-h-[9rem] flex-1 flex-col px-3" aria-labelledby="atlas-history-title">
          <div className="mb-3 flex items-center gap-2 px-1">
            <MessageSquareText className="h-4 w-4 text-atlas-muted" />
            <h2 id="atlas-history-title" className="sr-only">Atlas history</h2>
            {["Chats", "Prompts"].map(label => (
              <button key={label} type="button" aria-pressed={showChats === (label === "Chats")}
                className="rounded-md px-2 py-1 text-xs font-medium text-atlas-muted aria-pressed:bg-atlas-surface aria-pressed:text-atlas-foreground"
                onClick={() => { setShowChats(label === "Chats"); setSearch(""); }}>
                {label}
              </button>
            ))}
          </div>
          {historySyncFailed && (
            <p role="status" className="mb-2 px-1 text-xs text-atlas-muted">
              History couldn’t sync.{" "}
              <button type="button" className="underline" onClick={onRetryHistory}>Retry</button>
            </p>
          )}
          <label className="relative mb-2 block">
            <span className="sr-only">{searchLabel}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-atlas-muted" aria-hidden="true" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={searchLabel}
              className="h-9 border-atlas-border bg-atlas-background pl-9 text-sm text-atlas-foreground placeholder:text-atlas-muted focus-visible:ring-atlas-accent"
              aria-label={searchLabel}
            />
          </label>
          <div className="atlas-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto pb-4">
            {showChats ? matchingChats.length ? matchingChats.map(chat => (
              <Button key={chat.chat_id} variant="ghost" type="button"
                disabled={chatBusy}
                aria-current={chat.chat_id === activeChatId ? "true" : undefined}
                onClick={() => onOpenChat(chat.chat_id)}
                title={chat.title}
                className="h-auto min-h-10 w-full items-start justify-start gap-2 whitespace-normal px-2 py-2 text-left text-xs text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground aria-[current=true]:bg-atlas-surface aria-[current=true]:text-atlas-foreground">
                <span className="line-clamp-2 min-w-0 flex-1 break-words">{chat.title}</span>
                <span className="shrink-0 text-[10px]">{chat.turn_count} {chat.turn_count === 1 ? "turn" : "turns"}</span>
              </Button>
            )) : (
              <p className="px-2 py-3 text-xs text-atlas-muted" role="status">
                {loadingChats ? "Loading chats…" : search ? "No matching chats" : historySyncFailed ? "Chats unavailable" : "Your conversations will appear here."}
              </p>
            ) : prompts.length > 0 ? prompts.map((message, index) => (
              <Button
                key={`${index}-${message.content}`}
                type="button"
                variant="ghost"
                className="h-auto min-h-9 w-full justify-start whitespace-normal px-2 py-2 text-left text-xs leading-5 text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground"
                disabled={chatBusy}
                onClick={() => onUseMessage(message.content)}
                title={message.content}
              >
                <span className="line-clamp-2">{message.content}</span>
              </Button>
            )) : (
              <p className="px-2 py-3 text-xs text-atlas-muted">No recent prompts</p>
            )}
          </div>
        </section>
      )}

      <footer className={`mt-auto shrink-0 border-t border-atlas-border py-3 ${collapsed ? "px-2" : "px-3"}`}>
        {!collapsed && creditStatus && (
          <div className="mb-2 rounded-md border border-atlas-border bg-atlas-background px-3 py-2" aria-label="Atlas credit wallet">
            <div className="flex items-center justify-between text-xs">
              <span className="text-atlas-muted">{creditStatus.monthlyFreeAllowance ? "Free monthly credits" : "Available credits"}</span>
              <span className="font-semibold text-atlas-foreground">{creditStatus.available}</span>
            </div>
            {creditStatus.essentialMode && (
              <p className="mt-1 text-[11px] font-medium text-atlas-accent">Essential Mentorship Mode</p>
            )}
            {creditStatus.available <= 20 && !creditStatus.essentialMode && (
              <p className="mt-1 text-[11px] text-atlas-muted">Low-credit warning</p>
            )}
            {creditStatus.renewalAt && (
              <p className="mt-1 text-[11px] text-atlas-muted">
                {creditStatus.monthlyFreeAllowance ? "UTC allowance renews " : "Renews "}{new Date(creditStatus.renewalAt).toLocaleDateString()}
              </p>
            )}
            {creditStatus.monthlyFreeAllowance && <p className="mt-1 text-[11px] text-atlas-muted">Use remains subject to Atlas eligibility and pilot safeguards.</p>}
          </div>
        )}
        <Button asChild variant="ghost" className={`h-auto w-full ${collapsed ? "justify-center px-0" : "justify-start px-2"} py-2 text-atlas-foreground hover:bg-atlas-surface`} title={collapsed ? "Account" : undefined}>
          <Link to="/profile" aria-label="Account and profile">
            <UserRound className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-xs font-medium">{name || "Account"}</span>
                <span className="block truncate text-[11px] text-atlas-muted">{email}</span>
              </span>
            )}
          </Link>
        </Button>
        {!collapsed && (
          <div className="mt-2 px-2 text-[11px] text-atlas-muted">
            <div className="flex items-center justify-between">
              <span>{isFounder ? "Atlas access" : "Subscription"}</span>
              <span className="text-atlas-foreground">{tierLoading ? "Checking…" : tier}</span>
            </div>
            {isFounder && !tierLoading && (
              <div className="mt-1 flex items-center justify-between">
                <span className="rounded-full border border-atlas-accent/40 px-1.5 py-0.5 font-medium text-atlas-accent">Founder</span>
                <span className="text-atlas-foreground">Complimentary billing</span>
              </div>
            )}
            {isBetaTester && !isFounder && !tierLoading && (
              <div className="mt-1 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-atlas-accent/40 px-1.5 py-0.5 font-medium text-atlas-accent">Beta Tester</span>
                  <span className="text-atlas-foreground">No KSh 499 payment</span>
                </div>
                {betaExpiresAt && (
                  <p className="text-right text-atlas-muted">
                    Access until {new Date(betaExpiresAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </footer>
    </aside>
  );
}
