import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import type { TeamJoinRequest } from "@/lib/collaboration/workspaces";

export function RecruitmentApplications({ userId, onOpenWorkspaces }: { userId: string; onOpenWorkspaces: () => void }) {
  const [requests, setRequests] = useState<TeamJoinRequest[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError(false);
    const result = await supabase.from("team_join_requests").select("*").eq("requester_id", userId).order("created_at", { ascending: false }).limit(100);
    if (result.error) { setError(true); setLoading(false); return; }
    const ids = [...new Set(result.data.map(item => item.team_id))];
    const teams = ids.length ? await supabase.from("teams").select("id,name").in("id", ids) : { data: [], error: null };
    if (teams.error) { setError(true); setLoading(false); return; }
    setRequests(result.data); setNames(Object.fromEntries(teams.data.map(team => [team.id, team.name]))); setLoading(false);
  }, [userId]);
  useEffect(() => { void load(); }, [load]);
  const withdraw = async (id: string) => {
    if (busy) return; setBusy(id);
    const { error: failure } = await supabase.rpc("withdraw_team_join_request", { _request_id: id });
    if (failure) toast.error(failure.message); else { toast.success("Application withdrawn"); await load(); }
    setBusy(null);
  };
  return <section aria-label="Your applications" className="mx-auto w-full max-w-4xl p-4 sm:p-6">
    <h2 className="text-xl font-semibold">Applications</h2><p className="mt-1 text-sm text-muted-foreground">Track the teams you have applied to.</p>
    {loading ? <p role="status" className="mt-5 text-sm text-muted-foreground">Loading applications…</p> : error ? <p role="alert" className="mt-5 text-sm">Could not load applications. <button className="text-primary" onClick={() => void load()}>Try again</button></p> : !requests.length ? <p className="mt-5 text-sm text-muted-foreground">You have not applied to a team yet.</p> : <div className="mt-5 space-y-3">{requests.map(request => {
      const status = request.status === "pending" && Date.parse(request.expires_at) <= Date.now() ? "expired" : request.status;
      return <article key={request.id} className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{names[request.team_id] ?? "Team"}</h3><p className="mt-1 text-xs text-muted-foreground">{request.preferred_role || "Join request"} · {new Date(request.created_at).toLocaleDateString()}</p></div><span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{status}</span></div>{status === "pending" && <button type="button" disabled={!!busy} onClick={() => void withdraw(request.id)} className="mt-3 text-sm font-medium text-primary disabled:opacity-50">Withdraw application</button>}{status === "approved" && <button type="button" onClick={onOpenWorkspaces} className="mt-3 text-sm font-medium text-primary">Open My Workspaces</button>}</article>;
    })}</div>}
  </section>;
}
