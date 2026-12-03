import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import type { TeamJoinRequest } from "@/lib/collaboration/workspaces";

type Application = TeamJoinRequest & { motivation: string; project_experience: string; availability: string };
type Snapshot = { userId: string; own: Application[]; incoming: Application[]; teamNames: Record<string, string>; ownTeamNames: Record<string, string>; usernames: Record<string, string>; managed: string[] };

// Revalidate persisted links at the rendering boundary, including older records.
function safePortfolio(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function ApplicationDetails({ request }: { request: Application }) {
  const portfolio = safePortfolio(request.portfolio_url);
  return <dl className="mt-3 grid gap-2 text-sm">
    <div><dt className="font-medium">Skills</dt><dd className="break-words text-muted-foreground">{request.skills.join(", ") || "Not provided"}</dd></div>
    <div><dt className="font-medium">Experience level</dt><dd className="capitalize text-muted-foreground">{request.experience_level || "Not provided"}</dd></div>
    <div><dt className="font-medium">Intended contribution</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{request.intended_contribution || "Not provided"}</dd></div>
    {request.motivation && <div><dt className="font-medium">Why join</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{request.motivation}</dd></div>}
    {request.project_experience && <div><dt className="font-medium">Project experience</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{request.project_experience}</dd></div>}
    {request.availability && <div><dt className="font-medium">Availability</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{request.availability}</dd></div>}
    {portfolio && <div><dt className="font-medium">Portfolio</dt><dd><a href={portfolio} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">Open portfolio</a></dd></div>}
  </dl>;
}

export function RecruitmentApplications({ userId, onOpenWorkspaces }: { userId: string; onOpenWorkspaces: () => void }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "incoming" ? "incoming" : "own";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true); setError(false);
    try {
      const [ownResult, membershipResult] = await Promise.all([
        supabase.from("team_join_requests").select("*").eq("requester_id", userId).order("created_at", { ascending: false }).limit(100),
        supabase.from("team_members").select("team_id,role").eq("user_id", userId).eq("status", "active").in("role", ["owner", "admin"]),
      ]);
      if (ownResult.error || membershipResult.error) throw ownResult.error ?? membershipResult.error;
      const managed = membershipResult.data.map(item => item.team_id);
      const incomingResult = managed.length ? await supabase.from("team_join_requests").select("*").in("team_id", managed).order("created_at", { ascending: false }).limit(100) : { data: [], error: null };
      if (incomingResult.error) throw incomingResult.error;
      // RLS is authoritative; the membership filter additionally keeps the UI scoped to current managed teams.
      const incoming = incomingResult.data.filter(request => request.requester_id !== userId);
      const incomingTeamIds = [...new Set(incoming.map(request => request.team_id))];
      const ids = [...new Set([...ownResult.data, ...incoming].map(item => item.team_id))];
      const [teams, ownNames, usernameResults] = await Promise.all([
        ids.length ? supabase.from("teams").select("id,name").in("id", ids) : Promise.resolve({ data: [], error: null }),
        supabase.rpc("get_my_team_application_names"),
        Promise.all(incomingTeamIds.map(teamId => supabase.rpc("get_team_application_usernames", { _team_id: teamId }))),
      ]);
      if (teams.error || ownNames.error || usernameResults.some(result => result.error)) throw teams.error ?? ownNames.error ?? usernameResults.find(result => result.error)?.error;
      const usernames: Record<string, string> = {};
      for (const result of usernameResults) for (const row of result.data ?? []) if (row.username) usernames[row.request_id] = row.username;
      if (current !== generation.current) return;
      setSnapshot({ userId, own: ownResult.data as Application[], incoming: incoming as Application[], teamNames: Object.fromEntries(teams.data.map(team => [team.id, team.name])), ownTeamNames: Object.fromEntries((ownNames.data ?? []).map(item => [item.request_id, item.team_name])), usernames, managed });
    } catch {
      if (current !== generation.current) return;
      setSnapshot(null); setError(true);
    } finally { if (current === generation.current) setLoading(false); }
  }, [userId]);

  useEffect(() => { const requestGeneration = generation; void load(); return () => { requestGeneration.current++; }; }, [load]);
  const data = snapshot?.userId === userId ? snapshot : null;

  const act = async (request: Application, action: "withdraw" | "approve" | "decline") => {
    if (busy || !data) return;
    if (action !== "withdraw" && (!data.managed.includes(request.team_id) || request.requester_id === userId)) return;
    if (action === "withdraw" && request.requester_id !== userId) return;
    const description = action === "approve" ? "Approve this application and add the applicant as an ordinary team member?" : action === "decline" ? "Decline this application?" : "Withdraw this application?";
    if (!window.confirm(description)) return;
    const actionGeneration = generation.current;
    setBusy(request.id);
    try {
      const result = action === "withdraw" ? await supabase.rpc("withdraw_team_join_request", { _request_id: request.id }) : action === "approve" ? await supabase.rpc("approve_team_join_request", { _request_id: request.id }) : await supabase.rpc("decline_team_join_request", { _request_id: request.id });
      if (result.error) throw result.error;
      if (actionGeneration !== generation.current) return;
      if (action === "approve" && !result.data) { toast.error("The application has expired and was not approved."); await load(); return; }
      toast.success(action === "approve" ? "Application approved" : action === "decline" ? "Application declined" : "Application withdrawn");
      await load();
    } catch (failure) { if (actionGeneration === generation.current) toast.error(failure instanceof Error ? failure.message : "The application could not be updated."); }
    finally { setBusy(null); }
  };

  const requests = view === "own" ? data?.own ?? [] : data?.incoming ?? [];
  return <section aria-label="Applications" className="mx-auto w-full max-w-4xl p-4 sm:p-6">
    <h2 className="text-xl font-semibold">Applications</h2>
    <nav aria-label="Application views" className="mt-4 flex flex-wrap gap-4 border-b border-border">
      <button type="button" aria-pressed={view === "own"} onClick={() => setParams({ tab: "applications" })} className={`border-b-2 py-2 text-sm font-medium ${view === "own" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>My applications</button>
      {data && data.managed.length > 0 && <button type="button" aria-pressed={view === "incoming"} onClick={() => setParams({ tab: "applications", view: "incoming" })} className={`border-b-2 py-2 text-sm font-medium ${view === "incoming" ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>Incoming applications</button>}
    </nav>
    {loading ? <p role="status" className="mt-5 text-sm text-muted-foreground">Loading applications…</p> : error ? <p role="alert" className="mt-5 text-sm">Could not load applications. <button type="button" className="text-primary underline" onClick={() => void load()}>Try again</button></p> : !requests.length ? <p className="mt-5 text-sm text-muted-foreground">{view === "own" ? "You have not applied to a team yet." : "No applications for your teams yet."}</p> : <div className="mt-5 space-y-3">{requests.map(request => {
      const status = request.status === "pending" && Date.parse(request.expires_at) <= Date.now() ? "expired" : request.status;
      return <article key={request.id} className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="break-words font-semibold">{(view === "own" ? data?.ownTeamNames[request.id] : data?.teamNames[request.team_id]) ?? "Team"}</h3><p className="mt-1 text-xs text-muted-foreground">{view === "incoming" ? `${data?.usernames[request.id] ? `@${data.usernames[request.id]}` : "Applicant"} · ` : ""}{request.preferred_role || "Join request"} · <time dateTime={request.created_at}>{new Date(request.created_at).toLocaleDateString()}</time></p></div><span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">{status}</span></div>
        <details className="mt-3"><summary className="cursor-pointer text-sm font-medium">Application details</summary><ApplicationDetails request={request} /></details>
        <div className="mt-3 flex flex-wrap gap-3">{status === "pending" && view === "own" && <button type="button" disabled={!!busy} onClick={() => void act(request, "withdraw")} className="text-sm font-medium text-primary disabled:opacity-50">Withdraw application</button>}{status === "pending" && view === "incoming" && <><button type="button" disabled={!!busy} onClick={() => void act(request, "approve")} className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">Approve</button><button type="button" disabled={!!busy} onClick={() => void act(request, "decline")} className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-50">Decline</button></>}{status === "approved" && view === "own" && <button type="button" onClick={onOpenWorkspaces} className="text-sm font-medium text-primary">Open My Workspaces</button>}</div>
      </article>;
    })}</div>}
    {requests.length === 100 && <p className="mt-4 text-xs text-muted-foreground">Showing the latest 100 applications.</p>}
  </section>;
}
