import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Users, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { loadTeamHome } from "@/lib/collaboration/workspaces";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";

type Profile = { user_id: string; display_name: string; headline: string | null; bio: string | null; looking_for: string | null };
type Home = Awaited<ReturnType<typeof loadTeamHome>>;
const button = "rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50";

async function assertVisible(target: string) {
  const { data, error } = await supabase.from("pool_profiles").select("user_id").eq("user_id", target).maybeSingle();
  if (error || !data) throw new Error("This learner is no longer available in the Pool.");
}

async function getOptions(userId: string, email: string | null, target: string) {
  await assertVisible(target);
  const [home, publicGroups] = await Promise.all([
    loadTeamHome(userId, email),
    supabase.from("teams").select("*").eq("created_by", target).eq("is_discoverable", true).order("created_at", { ascending: false }).limit(100),
  ]);
  if (publicGroups.error) throw publicGroups.error;
  const ids = home.memberships.map(m => m.team_id);
  const managedIds = home.memberships.filter(m => m.role === "owner" || m.role === "admin").map(m => m.team_id);
  const [shared, outgoing] = await Promise.all([
    ids.length ? supabase.from("team_members").select("team_id").eq("user_id", target).eq("status", "active").in("team_id", ids) : Promise.resolve({ data: [], error: null }),
    managedIds.length ? supabase.from("team_invitations").select("team_id,expires_at").eq("invitee_id", target).eq("status", "pending").in("team_id", managedIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (shared.error || outgoing.error) throw shared.error ?? outgoing.error;
  const sharedIds = new Set((shared.data ?? []).map(r => r.team_id));
  const groups = [...(publicGroups.data ?? []), ...home.teams.filter(t => sharedIds.has(t.id))].filter((t,i,arr) => arr.findIndex(x => x.id === t.id) === i);
  const inviteGroups = home.teams.filter(t => managedIds.includes(t.id) && !sharedIds.has(t.id));
  return { home, groups, inviteGroups, outgoing: outgoing.data ?? [] };
}

type Options = Awaited<ReturnType<typeof getOptions>>;
function activeRequest(home: Home, teamId: string) {
  return home.joinRequests.find(r => r.team_id === teamId && Date.parse(r.expires_at) > Date.now());
}

export function LearnerCollaboration({ userId, email, profile, interests, onClose, onChanged, onBrowseGroups }: {
  userId: string; email: string | null; profile: Profile; interests: string[];
  onClose: () => void; onChanged: () => void; onBrowseGroups: () => void;
}) {
  const [options, setOptions] = useState<Options | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const reload = useCallback(async () => {
    const version = ++generation.current;
    try {
      const result = await getOptions(userId, email, profile.user_id);
      if (version === generation.current) { setOptions(result); setFailed(false); }
    } catch {
      if (version === generation.current) { setOptions(null); setFailed(true); }
    }
  }, [userId, email, profile.user_id]);
  useEffect(() => {
    void reload();
    const refresh = () => { void reload(); };
    window.addEventListener("focus", refresh);
    return () => { invalidate(); window.removeEventListener("focus", refresh); };
  }, [reload, invalidate]);
  const act = async (kind: "join" | "withdraw" | "invite", teamId: string) => {
    if (operation.current) return;
    operation.current = true; setBusy(true);
    try {
      const latest = await getOptions(userId, email, profile.user_id);
      if (kind === "join") {
        if (!latest.groups.some(t => t.id === teamId && t.is_discoverable && t.created_by === profile.user_id) || latest.home.memberships.some(m => m.team_id === teamId)) throw new Error("This group is no longer available to join.");
        const { data, error } = await supabase.rpc("request_to_join_team", { _team_id: teamId });
        if (error || !data) throw new Error("Couldn't submit the join request. You may have reached a request limit.");
        toast.success("Join request sent for admin approval.");
      } else if (kind === "withdraw") {
        const pending = activeRequest(latest.home, teamId);
        if (!pending) throw new Error("This request is no longer pending.");
        const { error } = await supabase.rpc("withdraw_team_join_request", { _request_id: pending.id });
        if (error) throw new Error("Couldn't withdraw the request.");
        toast.success("Request withdrawn.");
      } else {
        if (!latest.inviteGroups.some(t => t.id === teamId)) throw new Error("This invitation is no longer available.");
        const { data, error } = await supabase.rpc("create_team_invitation", { _team_id: teamId, _invitee_id: profile.user_id });
        if (error || !data) throw new Error("Couldn't send the invitation. Check your group permissions or invitation limits.");
        toast.success("Group invitation sent.");
      }
      onChanged();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't complete the request."); }
    finally { await reload(); operation.current = false; setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl p-5 sm:p-6">
      <DialogHeader className="pr-7 text-left">
        <div className="mb-2 flex items-center gap-3"><div aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent-blue to-accent-purple font-bold text-white">{profile.display_name.charAt(0).toUpperCase()}</div><div className="min-w-0"><DialogTitle className="break-words text-xl">{profile.display_name}</DialogTitle><DialogDescription className="mt-1 break-words">{profile.headline || "CareerSourcer learner"}</DialogDescription></div></div>
      </DialogHeader>
      {profile.bio && <p className="whitespace-pre-wrap break-words text-sm">{profile.bio}</p>}
      {profile.looking_for && <div className="rounded-xl border border-border bg-muted/30 p-3"><p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Looking for</p><p className="break-words text-sm">{profile.looking_for}</p></div>}
      <div className="flex flex-wrap gap-2">{interests.map((interest,i) => <span key={interest+i} className="rounded-full bg-accent-blue/10 px-3 py-1 text-xs text-accent-blue">{interest}</span>)}</div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-3"><h3 className="font-semibold">Groups & collaboration</h3><button type="button" disabled={busy} aria-label="Refresh collaboration options" className={button} onClick={() => void reload()}><RefreshCw className="h-4 w-4" /></button></div>
      {failed ? <p role="alert" className="text-sm text-muted-foreground">Collaboration options are unavailable. Refresh to retry.</p> : !options ? <p role="status" className="text-sm text-muted-foreground">Loading collaboration options…</p> : <>
        {options.groups.length ? options.groups.map(team => {
          const member = options.home.memberships.some(m => m.team_id === team.id);
          const pending = activeRequest(options.home, team.id);
          const invited = options.home.invitations.some(i => i.team_id === team.id && Date.parse(i.expires_at) > Date.now());
          return <div key={team.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"><div className="flex min-w-0 items-center gap-2"><Users className="h-4 w-4 shrink-0 text-accent-blue"/><span className="break-words text-sm font-semibold">{team.name}</span></div>{member ? <Link className={button} to={"/collaboration?team="+encodeURIComponent(team.id)}>Open group</Link> : invited ? <button className={button} disabled={busy} onClick={onBrowseGroups}>View invitation</button> : pending ? <div className="flex flex-wrap items-center gap-2"><span role="status" className="text-xs text-muted-foreground">Awaiting approval</span><button className={button} disabled={busy} onClick={() => void act("withdraw",team.id)}>Withdraw</button></div> : <button className={button+" bg-primary text-primary-foreground hover:bg-primary/90"} disabled={busy} onClick={() => void act("join",team.id)}>Request to join</button>}</div>;
        }) : <p className="text-sm text-muted-foreground">No discoverable groups started by this learner, or groups you share, are currently available.</p>}
        {options.inviteGroups.length > 0 && <section className="space-y-2 border-t border-border pt-3"><h3 className="font-semibold">Invite to your group</h3>{options.inviteGroups.map(team => {
          const pending = options.outgoing.some(i => i.team_id === team.id && Date.parse(i.expires_at) > Date.now());
          return <div key={team.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"><span className="break-words text-sm">{team.name}</span><button type="button" className={button} disabled={busy || pending} onClick={() => void act("invite",team.id)}>{pending ? "Invitation pending" : "Send invitation"}</button></div>;
        })}</section>}
        {!options.groups.length && !options.inviteGroups.length && <div className="space-y-2 rounded-lg border border-dashed border-border p-3"><p className="text-sm text-muted-foreground">Create a group first, then return here to invite this learner. Personal messaging is not enabled.</p><button type="button" disabled={busy} className={button} onClick={onBrowseGroups}>Find or create a group</button></div>}
      </>}
      <p className="text-xs text-muted-foreground">Membership requires approval or invitation acceptance. Keep personal contact details private.</p>
    </DialogContent>
  </Dialog>;
}
