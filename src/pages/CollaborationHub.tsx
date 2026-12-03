import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import CollaborationWorkspace from "./CollaborationWorkspace";
import Pool from "./Pool";
import { RecruitmentDiscover } from "@/components/collaboration/RecruitmentDiscover";
import { RecruitmentApplications } from "@/components/collaboration/RecruitmentApplications";

export default function CollaborationHub() {
  const { user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab = requested === "discover" || requested === "applications" ? requested : "workspaces";
  const people = params.get("view") === "people";
  const select = (next: string, view?: string) => setParams(view ? { tab: next, view } : { tab: next });
  return <main className="dark flex h-[100dvh] min-h-0 flex-col bg-background text-foreground">
    <header className="shrink-0 border-b border-border px-4 pt-3 sm:px-6">
      <h1 className="text-lg font-semibold">Collaboration Hub</h1>
      <nav aria-label="Collaboration Hub" className="mt-2 flex gap-5 overflow-x-auto">
        {([['workspaces', 'My Workspaces'], ['discover', 'Discover'], ['applications', 'Applications']] as const).map(([id, label]) => <button type="button" key={id} onClick={() => select(id)} aria-current={tab === id ? 'page' : undefined} className={`shrink-0 border-b-2 py-2 text-sm font-medium ${tab === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}>{label}</button>)}
      </nav>
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto">
      {tab === "workspaces" ? <CollaborationWorkspace key={user?.id} embedded /> : loading ? <p role="status" className="p-6 text-sm text-muted-foreground">Loading…</p> : !user ? <div className="p-6 text-sm">Please <a className="text-primary underline" href="/auth?next=%2Fcollaboration">sign in</a> to use the Collaboration Hub.</div> : tab === "applications" ? <RecruitmentApplications key={user.id} userId={user.id} onOpenWorkspaces={() => select("workspaces")} /> : <>
        <nav aria-label="Discover" className="flex gap-4 px-5 pt-4"><button type="button" onClick={() => select('discover')} aria-pressed={!people} className={!people ? 'font-semibold text-primary' : 'text-muted-foreground'}>Teams</button><button type="button" onClick={() => select('discover', 'people')} aria-pressed={people} className={people ? 'font-semibold text-primary' : 'text-muted-foreground'}>People</button></nav>
        {people ? <Pool embedded /> : <RecruitmentDiscover key={user.id} userId={user.id} />}
      </>}
    </div>
  </main>;
}
