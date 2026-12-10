import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Users, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { loadTeamHome, createTeam } from "@/lib/collaboration/workspaces";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";

type Home = Awaited<ReturnType<typeof loadTeamHome>>;

export function PoolGroups({ userId, email }: { userId: string; email: string | null }) {
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [discoverable, setDiscoverable] = useState(true);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const generation = useRef(0);
  const pendingAction = useRef(false);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    try {
      const next = await loadTeamHome(userId, email);
      if (request === generation.current) { setHome(next); setError(false); }
    } catch {
      if (request === generation.current) { setError(true); setHome(null); }
    }
  }, [userId, email]);
  const invalidateRequests = useCallback(() => {
    generation.current++;
  }, []);

  useEffect(() => {
    void reload();
    const refresh = () => { if (document.visibilityState === "visible") void reload(); };
    window.addEventListener("focus", refresh);
    return () => { invalidateRequests(); window.removeEventListener("focus", refresh); };
  }, [reload, invalidateRequests]);
  const act = async (work: () => Promise<void>, message: string) => {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setBusy(true);
    try { await work(); toast.success(message); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not complete this request."); }
    finally { await reload(); pendingAction.current = false; setBusy(false); }
  };
  const memberships = home?.memberships ?? [];
  const pending = home?.joinRequests.filter(r => Date.parse(r.expires_at) > Date.now()) ?? [];
  const teams = tab === "mine"
    ? home?.teams.filter(t => memberships.some(m => m.team_id === t.id)) ?? []
    : home?.discoverableTeams.filter(t => !memberships.some(m => m.team_id === t.id)) ?? [];
  const visible = teams.filter(t => t.name.toLowerCase().includes(query.trim().toLowerCase()));
  const button = "rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50";
  return (
    <section className="mb-8 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-label="Groups">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-bold">Groups</h2><p className="text-sm text-muted-foreground">Find a team or continue building with yours.</p></div>
        <div className="flex gap-2"><button type="button" className={button} onClick={() => void reload()} aria-label="Refresh groups"><RefreshCw className="h-4 w-4" /></button><button type="button" className={button} aria-expanded={creating} onClick={() => setCreating(v => !v)}><Plus className="mr-1 inline h-4 w-4" /> Create group</button></div>
      </div>
      {creating && <form className="space-y-3 rounded-xl border border-border p-3" onSubmit={e => { e.preventDefault(); void act(async () => { await createTeam(name, discoverable); setName(""); setCreating(false); setTab("mine"); }, "Group created"); }}>
        <input aria-label="Group name" value={name} onChange={e => setName(e.target.value)} maxLength={80} required className="w-full rounded-lg border border-border bg-background p-2 text-sm" placeholder="Group name" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={discoverable} onChange={e => setDiscoverable(e.target.checked)} /> Advertise this group in the Pool</label>
        <button disabled={busy || !name.trim()} className={button}>Create group</button>
      </form>}
      <div className="flex gap-2" aria-label="Group view">
        <button type="button" aria-pressed={tab === "discover"} className={button + (tab === "discover" ? " bg-primary/10 text-primary" : "")} onClick={() => setTab("discover")}>Discover groups</button>
        <button type="button" aria-pressed={tab === "mine"} className={button + (tab === "mine" ? " bg-primary/10 text-primary" : "")} onClick={() => setTab("mine")}>My groups ({memberships.length})</button>
      </div>
      <input aria-label="Search groups" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search groups by name" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" />
      {error ? <p role="alert" className="text-sm text-muted-foreground">Groups could not be loaded. Use Refresh groups to retry.</p> : !home ? <p role="status" className="text-sm text-muted-foreground">Loading groups…</p> : <>
        {home.invitations.length > 0 && <section className="space-y-2" aria-label="Group invitations"><h3 className="text-sm font-semibold">Invitations</h3>{home.invitations.map(inv => <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"><span>{home.teams.find(t => t.id === inv.team_id)?.name ?? "Invited group"}</span><div className="flex gap-2"><button disabled={busy} className={button} onClick={() => void act(async () => { const { data, error } = await supabase.rpc("accept_team_invitation", { _invitation_id: inv.id }); if(error) throw new Error(error.message); if(!data) throw new Error("Invitation expired."); }, "Invitation accepted")}>Accept</button><button disabled={busy} className={button} onClick={() => void act(async () => { const { error } = await supabase.rpc("decline_team_invitation", { _invitation_id: inv.id }); if(error) throw new Error(error.message); }, "Invitation declined")}>Decline</button></div></div>)}</section>}
        <div className="grid gap-3 sm:grid-cols-2">{visible.map(team => {
          const member = memberships.find(m => m.team_id === team.id);
          const request = pending.find(r => r.team_id === team.id);
          return <article key={team.id} className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-3"><div className="rounded-lg bg-primary/10 p-3 text-primary"><Users className="h-5 w-5" /></div><div className="min-w-0"><h3 className="break-words font-semibold">{team.name}</h3><p className="text-xs capitalize text-muted-foreground">{member ? member.role : "Discoverable group"}</p></div></div>
            {member ? <Link className={button + " text-center"} to={"/collaboration?team=" + encodeURIComponent(team.id)}>Open group</Link> : request ? <div className="flex flex-wrap items-center justify-between gap-2"><span role="status" className="text-sm text-muted-foreground">Awaiting approval</span><button type="button" disabled={busy} className={button} onClick={() => void act(async () => { const { error } = await supabase.rpc("withdraw_team_join_request", { _request_id: request.id }); if(error) throw new Error(error.message); }, "Request withdrawn")}>Withdraw</button></div> : <button type="button" disabled={busy} className={button} onClick={() => void act(async () => { const { data, error } = await supabase.rpc("request_to_join_team", { _team_id: team.id }); if(error) throw new Error(error.message); if(!data) throw new Error("Request not confirmed."); }, "Join request sent")}>Request to join</button>}
          </article>;
        })}</div>
        {!visible.length && <p className="text-sm text-muted-foreground">{tab === "mine" ? "No matching groups you belong to." : "No matching discoverable groups."}</p>}
      </>}
    </section>
  );
}
