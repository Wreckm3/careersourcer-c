import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Users, Plus, RefreshCw, Search, ArrowUpRight, Briefcase, Pencil } from "lucide-react";
import { toast } from "sonner";
import { loadTeamHome, createTeam, type CollaborationTeam, type TeamJoinRequest } from "@/lib/collaboration/workspaces";
import { supabaseWithLocalTypes as supabase, type DatabaseWithLocalMigrations } from "@/integrations/supabase/migrationClient";
import { categories } from "@/data/curriculum";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type Home = Awaited<ReturnType<typeof loadTeamHome>>;
type Advert = DatabaseWithLocalMigrations["public"]["Tables"]["team_recruitment"]["Row"];
const branches = categories.flatMap(c => c.branches.map(b => ({ id: b.id, title: b.title })));
const branchName = (id: string) => branches.find(b => b.id === id)?.title ?? id;
const field = "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus-visible:ring-2 focus-visible:ring-primary";
const button = "rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50";
const primary = "rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const empty = { headline: "", description: "", branch: "game-development", roles: "", showcase: "", published: false };
const expiryStatus = (r: TeamJoinRequest) => r.status === "pending" && Date.parse(r.expires_at) <= Date.now() ? "expired" : r.status;

export function PoolGroups({ userId, email }: { userId: string; email: string | null }) {
  const [home, setHome] = useState<Home | null>(null);
  const [adverts, setAdverts] = useState<Advert[]>([]);
  const [applications, setApplications] = useState<TeamJoinRequest[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [discoverable, setDiscoverable] = useState(true);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("");
  const [tab, setTab] = useState<"discover" | "mine" | "applications">("discover");
  const [preview, setPreview] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState(empty);
  const [role, setRole] = useState("");
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const pendingAction = useRef(false);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    try {
      const [next, ads, requests] = await Promise.all([
        loadTeamHome(userId, email),
        supabase.from("team_recruitment").select("*").limit(500),
        supabase.from("team_join_requests").select("*").eq("requester_id", userId).order("created_at", { ascending: false }).limit(100),
      ]);
      if (ads.error || requests.error) throw ads.error ?? requests.error;
      if (request === generation.current) { setHome(next); setAdverts(ads.data ?? []); setApplications(requests.data ?? []); setError(false); }
    } catch {
      if (request === generation.current) { setError(true); setHome(null); setAdverts([]); setApplications([]); }
    }
  }, [userId, email]);
  useEffect(() => {
    void reload();
    const refresh = () => { if (document.visibilityState === "visible") void reload(); };
    window.addEventListener("focus", refresh);
    return () => { generation.current++; window.removeEventListener("focus", refresh); };
  }, [reload]);
  const act = async (work: () => Promise<void>, success: string) => {
    if (pendingAction.current) return;
    pendingAction.current = true; setBusy(true);
    try { await work(); toast.success(success); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not complete this request."); }
    finally { await reload(); pendingAction.current = false; setBusy(false); }
  };
  const memberships = home?.memberships ?? [];
  const ownTeams = home?.teams.filter(t => memberships.some(m => m.team_id === t.id)) ?? [];
  const discoverTeams = home?.discoverableTeams.filter(t => !memberships.some(m => m.team_id === t.id) && adverts.some(a => a.team_id === t.id && a.published)) ?? [];
  const allTeams = [...ownTeams, ...discoverTeams];
  const activeTeam = allTeams.find(t => t.id === preview);
  const activeAd = adverts.find(a => a.team_id === preview);
  const activeRequest = applications.find(r => r.team_id === preview && expiryStatus(r) === "pending");
  const activeMember = memberships.find(m => m.team_id === preview);
  const editTeam = ownTeams.find(t => t.id === editing);
  const editAllowed = memberships.some(m => m.team_id === editing && (m.role === "owner" || m.role === "admin"));
  const visible = (tab === "mine" ? ownTeams : discoverTeams).filter(t => {
    const ad = adverts.find(a => a.team_id === t.id);
    return (!branch || tab === "mine" || ad?.branch === branch) && [t.name, ad?.headline, ad?.description, ...(ad?.roles ?? [])].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });
  const openPreview = (id: string) => { setPreview(id); setRole(""); setMessage(""); };
  const edit = (team: CollaborationTeam) => {
    const ad = adverts.find(a => a.team_id === team.id);
    setDraft(ad ? { headline: ad.headline, description: ad.description, branch: ad.branch, roles: ad.roles.join("\n"), showcase: ad.showcase, published: ad.published } : { ...empty });
    setEditing(team.id);
  };
  const save = async () => {
    if (!editing || !editAllowed || !editTeam) throw new Error("Group manager access required.");
    const roles = [...new Set(draft.roles.split("\n").map(x => x.trim()).filter(Boolean))];
    if (!roles.length || roles.length > 8 || roles.some(x => x.length > 80)) throw new Error("Enter one to eight roles, up to 80 characters each.");
    if (draft.published && !editTeam.is_discoverable) throw new Error("Enable group discovery in its workspace settings before publishing.");
    const values = { headline: draft.headline.trim(), description: draft.description.trim(), branch: draft.branch, roles, showcase: draft.showcase.trim(), published: draft.published };
    if (!values.headline || !values.description) throw new Error("Add a headline and description.");
    const result = adverts.some(a => a.team_id === editing)
      ? await supabase.from("team_recruitment").update(values).eq("team_id", editing).select("team_id").single()
      : await supabase.from("team_recruitment").insert({ team_id: editing, ...values }).select("team_id").single();
    if (result.error || !result.data) throw new Error(result.error?.message ?? "Advert not saved.");
    setEditing(null);
  };
  const withdraw = (r: TeamJoinRequest) => void act(async () => {
    const { error } = await supabase.rpc("withdraw_team_join_request", { _request_id: r.id });
    if (error) throw new Error(error.message);
  }, "Application withdrawn");
  return <section className="mb-8 space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-label="Group recruitment">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="mb-1 text-xs font-bold uppercase tracking-widest text-primary">Collaboration</p><h2 className="text-2xl font-bold">Find your next team.</h2><p className="text-sm text-muted-foreground">Discover projects, apply for a role, or recruit for your own group.</p></div>
      <div className="flex gap-2"><button type="button" className={button} onClick={() => void reload()} aria-label="Refresh groups"><RefreshCw className="h-4 w-4" /></button><button type="button" className={primary} aria-expanded={creating} onClick={() => setCreating(v => !v)}><Plus className="mr-1 inline h-4 w-4" /> Create group</button></div>
    </div>
    {creating && <form className="space-y-3 rounded-xl border border-border p-4" onSubmit={e => { e.preventDefault(); void act(async () => { await createTeam(name, discoverable); setName(""); setCreating(false); setTab("mine"); setQuery(""); }, "Group created. Edit its recruitment advert when ready."); }}>
      <input aria-label="Group name" value={name} onChange={e => setName(e.target.value)} maxLength={80} required className={field} placeholder="Group name" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={discoverable} onChange={e => setDiscoverable(e.target.checked)} /> Allow discovery when I publish an advert</label><button disabled={busy || !name.trim()} className={primary}>Create group</button>
    </form>}
    <div className="flex flex-wrap gap-2" aria-label="Group view">{([['discover','Discover teams'],['mine',`My groups (${memberships.length})`],['applications','Applications']] as const).map(([id,label]) => <button key={id} type="button" aria-pressed={tab===id} className={button+(tab===id?" bg-primary/10 text-primary border-primary/40":"")} onClick={()=>{setTab(id);setQuery("");}}>{label}</button>)}</div>
    {tab !== "applications" && <div className="flex flex-col gap-2 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><input aria-label="Search groups" className={field+" pl-9"} placeholder="Search teams, skills or roles" value={query} onChange={e=>setQuery(e.target.value)}/></div>{tab==="discover"&&<select aria-label="Filter by career branch" className={field+" sm:w-52"} value={branch} onChange={e=>setBranch(e.target.value)}><option value="">All branches</option>{branches.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>}</div>}
    {error ? <p role="alert" className="text-sm text-muted-foreground">Groups could not be loaded. Refresh to retry.</p> : !home ? <p role="status" className="text-sm text-muted-foreground">Loading groups…</p> : <>
      {home.invitations.length > 0 && <section className="space-y-2" aria-label="Group invitations"><h3 className="text-sm font-semibold">Invitations</h3>{home.invitations.map(inv => <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"><span>{home.teams.find(t => t.id === inv.team_id)?.name ?? "Invited group"}</span><div className="flex gap-2"><button disabled={busy} className={button} onClick={() => void act(async () => { const { data, error } = await supabase.rpc("accept_team_invitation", { _invitation_id: inv.id }); if(error) throw new Error(error.message); if(!data) throw new Error("Invitation expired."); }, "Invitation accepted")}>Accept</button><button disabled={busy} className={button} onClick={() => void act(async () => { const { error } = await supabase.rpc("decline_team_invitation", { _invitation_id: inv.id }); if(error) throw new Error(error.message); }, "Invitation declined")}>Decline</button></div></div>)}</section>}
      {tab === "applications" ? <div className="space-y-3">{applications.map(r => <article key={r.id} className="rounded-xl border border-border p-4"><div className="flex justify-between gap-3"><div><h3 className="font-semibold">{[...home.teams,...home.discoverableTeams].find(t=>t.id===r.team_id)?.name??"Group application"}</h3><p className="text-sm text-muted-foreground">{r.requested_role ?? "General membership"}</p></div><span className="text-xs font-semibold capitalize">{expiryStatus(r)}</span></div>{r.application_message&&<p className="mt-2 break-words text-sm">{r.application_message}</p>}{expiryStatus(r)==="pending"&&<button className={button+" mt-3"} disabled={busy} onClick={()=>withdraw(r)}>Withdraw</button>}</article>)}{!applications.length&&<p className="text-sm text-muted-foreground">No applications yet.</p>}</div> : <div className="grid gap-4 sm:grid-cols-2">{visible.map(team=>{
        const ad=adverts.find(a=>a.team_id===team.id); const member=memberships.find(m=>m.team_id===team.id); const manager=member?.role==="owner"||member?.role==="admin"; const pending=applications.some(r=>r.team_id===team.id&&expiryStatus(r)==="pending");
        return <article key={team.id} className="overflow-hidden rounded-2xl border border-border bg-background transition-colors hover:border-primary/50">
          <button type="button" onClick={()=>openPreview(team.id)} className="w-full text-left" aria-label={`Preview ${team.name}`}><div className="relative flex h-24 items-end justify-between bg-gradient-to-br from-primary/20 via-muted to-background p-4"><div className="rounded-xl border border-border bg-card p-3 text-primary"><Users className="h-6 w-6"/></div><span className="rounded-full bg-card px-2.5 py-1 text-xs font-medium">{member?member.role:pending?"Application pending":"Recruiting"}</span></div><div className="space-y-2 p-4"><div className="flex items-start justify-between gap-2"><h3 className="break-words text-lg font-bold">{team.name}</h3><ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground"/></div>{ad?<><p className="text-xs font-semibold text-primary">{branchName(ad.branch)}</p><p className="line-clamp-2 break-words text-sm text-muted-foreground">{ad.headline}</p><div className="flex flex-wrap gap-1">{ad.roles.slice(0,4).map((r,i)=><span key={i} className="rounded-full bg-muted px-2 py-1 text-xs">{r}</span>)}</div></>:<p className="text-sm text-muted-foreground">No recruitment advert yet.</p>}</div></button>
          <div className="flex flex-wrap gap-2 border-t border-border p-3">{member?<><Link className={button} to={"/collaboration?team="+encodeURIComponent(team.id)}>Open workspace</Link>{manager&&<button className={button} type="button" disabled={busy} onClick={()=>edit(team)}><Pencil className="mr-1 inline h-3.5 w-3.5"/> {ad?"Edit advert":"Create advert"}</button>}</>:<button type="button" className={primary+" w-full"} onClick={()=>openPreview(team.id)}>{pending?"View application":"View team & apply"}</button>}</div>
        </article>;
      })}{!visible.length&&<p className="col-span-full rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{tab==="mine"?"No matching groups. Create one to start building.":"No matching published recruitment adverts yet."}</p>}</div>}
    </>}
    <Dialog open={!!preview} onOpenChange={open=>{if(!open)setPreview(null);}}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{activeTeam?.name??"Team preview"}</DialogTitle><DialogDescription>{activeAd?.headline??"Group recruitment details"}</DialogDescription></DialogHeader>{!activeTeam?<p className="text-sm">This preview is no longer available.</p>:<><p className="text-sm font-semibold text-primary">{activeAd?branchName(activeAd.branch):"Group workspace"}</p>{activeAd&&<><p className="whitespace-pre-wrap break-words text-sm">{activeAd.description}</p>{activeAd.showcase&&<section><h3 className="font-semibold">What we're building</h3><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{activeAd.showcase}</p></section>}<section><h3 className="font-semibold">Open roles</h3><div className="mt-2 flex flex-wrap gap-2">{activeAd.roles.map((r,i)=><span key={i} className="rounded-lg border border-border p-2 text-sm"><Briefcase className="mr-1 inline h-3.5 w-3.5"/>{r}</span>)}</div></section></>}{activeMember?<Link className={primary} to={"/collaboration?team="+encodeURIComponent(activeTeam.id)}>Open workspace</Link>:activeRequest?<div className="space-y-2"><p role="status" className="text-sm">Awaiting manager approval{activeRequest.requested_role?` · ${activeRequest.requested_role}`:""}</p><button type="button" className={button} disabled={busy} onClick={()=>withdraw(activeRequest)}>Withdraw application</button></div>:activeAd?.published&&<form className="space-y-3 border-t border-border pt-4" onSubmit={e=>{e.preventDefault();void act(async()=>{const {data,error}=await supabase.rpc("apply_to_team_recruitment",{_team_id:activeTeam.id,_role:role,_message:message});if(error||!data)throw new Error(error?.message??"Application not confirmed.");setPreview(null);setTab("applications");},"Application sent");}}><label className="block text-sm font-medium">Choose a role<select required className={field} value={role} onChange={e=>setRole(e.target.value)}><option value="">Select a role</option>{activeAd.roles.map((r,i)=><option key={i} value={r}>{r}</option>)}</select></label><label className="block text-sm font-medium">Why would you like to join?<textarea required maxLength={500} className={field} rows={4} value={message} onChange={e=>setMessage(e.target.value)}/></label><p className="text-xs text-muted-foreground">Only group managers and you can see your application. Keep contact details and private information out.</p><button disabled={busy||!role||!message.trim()} className={primary}>Submit application</button></form>}</>}</DialogContent></Dialog>
    <Dialog open={!!editing} onOpenChange={open=>{if(!open)setEditing(null);}}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>Recruitment advert</DialogTitle><DialogDescription>Publish only information you want signed-in learners to see. Private projects are not copied here.</DialogDescription></DialogHeader>{editTeam&&editAllowed?<form className="space-y-3" onSubmit={e=>{e.preventDefault();void act(save,"Recruitment advert saved");}}><label className="block text-sm font-medium">Headline<input className={field} required maxLength={120} value={draft.headline} onChange={e=>setDraft(d=>({...d,headline:e.target.value}))}/></label><label className="block text-sm font-medium">Career branch<select className={field} value={draft.branch} onChange={e=>setDraft(d=>({...d,branch:e.target.value}))}>{branches.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label><label className="block text-sm font-medium">Team objectives<textarea className={field} required maxLength={1200} rows={4} value={draft.description} onChange={e=>setDraft(d=>({...d,description:e.target.value}))}/></label><label className="block text-sm font-medium">Open roles (one per line, maximum 8)<textarea className={field} required maxLength={647} rows={4} value={draft.roles} onChange={e=>setDraft(d=>({...d,roles:e.target.value}))}/></label><label className="block text-sm font-medium">Public project showcase (optional)<textarea className={field} maxLength={600} rows={3} value={draft.showcase} onChange={e=>setDraft(d=>({...d,showcase:e.target.value}))}/></label><label className="flex gap-2 text-sm"><input type="checkbox" checked={draft.published} onChange={e=>setDraft(d=>({...d,published:e.target.checked}))}/> Publish recruitment advert</label>{!editTeam.is_discoverable&&<p className="text-xs text-muted-foreground">This team is private. Enable discovery in workspace settings to publish.</p>}<button className={primary} disabled={busy}>Save advert</button></form>:<p className="text-sm">Manager access required.</p>}</DialogContent></Dialog>
  </section>;
}
