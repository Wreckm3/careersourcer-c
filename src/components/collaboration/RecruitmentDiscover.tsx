import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { submitTeamApplication } from "@/lib/collaboration/recruitment";
import type { CollaborationTeam } from "@/lib/collaboration/workspaces";

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Please try again.";

export function RecruitmentDiscover({ userId }: { userId: string }) {
  const [teams, setTeams] = useState<CollaborationTeam[]>([]);
  const [memberships, setMemberships] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [selected, setSelected] = useState<CollaborationTeam | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError(false);
    const [teamResult, memberResult, requestResult] = await Promise.all([
      supabase.from("teams").select("*").eq("is_discoverable", true).order("created_at", { ascending: false }).limit(100),
      supabase.from("team_members").select("team_id").eq("user_id", userId).eq("status", "active"),
      supabase.from("team_join_requests").select("team_id,expires_at").eq("requester_id", userId).eq("status", "pending"),
    ]);
    if (teamResult.error || memberResult.error || requestResult.error) { setError(true); setLoading(false); return; }
    setTeams(teamResult.data); setMemberships(memberResult.data.map(item => item.team_id));
    setPending(requestResult.data.filter(item => Date.parse(item.expires_at) > Date.now()).map(item => item.team_id));
    setLoading(false);
  }, [userId]);
  useEffect(() => { void load(); }, [load]);
  const filtered = teams.filter(team => `${team.name} ${team.description} ${team.required_skills.join(" ")} ${team.recruitment_roles.join(" ")}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="mx-auto w-full max-w-5xl p-4 sm:p-6" aria-label="Discover teams">
    <div className="mb-5"><h2 className="text-xl font-semibold">Discover teams</h2><p className="mt-1 text-sm text-muted-foreground">Find a group building something together.</p></div>
    <label className="sr-only" htmlFor="team-search">Search teams</label><input id="team-search" className={`${field} mb-5`} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search teams, skills or roles" />
    {loading ? <p role="status" className="text-sm text-muted-foreground">Loading teams…</p> : error ? <p role="alert" className="text-sm">Could not load teams. <button className="text-primary" onClick={() => void load()}>Try again</button></p> : !filtered.length ? <p className="text-sm text-muted-foreground">No teams match your search.</p> : <div className="grid gap-3 md:grid-cols-2">{filtered.map(team => <article key={team.id} className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words font-semibold">{team.name}</h3><p className="mt-1 text-xs text-muted-foreground">{team.recruitment_open ? "Open to applications" : "Applications closed"}</p></div><span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 font-semibold text-primary">{team.name.slice(0, 2).toUpperCase()}</span></div>
      {team.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{team.description}</p>}
      {!!team.required_skills.length && <p className="mt-3 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Skills:</span> {team.required_skills.join(", ")}</p>}
      {!!team.recruitment_roles.length && <p className="mt-2 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Roles:</span> {team.recruitment_roles.join(", ")}</p>}
      <button type="button" disabled={!team.recruitment_open || !team.recruitment_roles.length || memberships.includes(team.id) || pending.includes(team.id)} onClick={() => setSelected(team)} className="mt-4 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{memberships.includes(team.id) ? "Member" : pending.includes(team.id) ? "Application pending" : !team.recruitment_open ? "Closed" : !team.recruitment_roles.length ? "No roles listed" : "Apply"}</button>
    </article>)}</div>}
    {selected && <ApplicationForm team={selected} onClose={() => setSelected(null)} onSubmitted={() => { setSelected(null); void load(); }} />}
  </section>;
}

function ApplicationForm({ team, onClose, onSubmitted }: { team: CollaborationTeam; onClose: () => void; onSubmitted: () => void }) {
  const [role, setRole] = useState("");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState("");
  const [contribution, setContribution] = useState("");
  const [portfolio, setPortfolio] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setBusy(true);
    try { await submitTeamApplication({ teamId: team.id, role, skills, experience, contribution, portfolio }); toast.success("Application sent"); onSubmitted(); }
    catch (error) { toast.error(errorMessage(error)); } finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose} onKeyDown={event => { if (event.key === "Escape") onClose(); }}>
    <div role="dialog" aria-modal="true" aria-labelledby="application-title" className="max-h-[90dvh] w-full overflow-y-auto rounded-t-xl border border-border bg-card p-5 sm:max-w-lg sm:rounded-xl" onClick={event => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-3"><h2 id="application-title" className="text-lg font-semibold">Apply to {team.name}</h2><button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-muted-foreground hover:bg-muted" aria-label="Close application">✕</button></div>
      <form onSubmit={event => void submit(event)} className="mt-4 space-y-3">
        <label className="block text-sm">Preferred role<select className={`${field} mt-1`} value={role} onChange={event => setRole(event.target.value)} required><option value="">Select a role</option>{team.recruitment_roles.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="block text-sm">Skills <span className="text-xs text-muted-foreground">(comma separated)</span><input className={`${field} mt-1`} value={skills} onChange={event => setSkills(event.target.value)} maxLength={809} required /></label>
        <label className="block text-sm">Experience level<select className={`${field} mt-1`} value={experience} onChange={event => setExperience(event.target.value)} required><option value="">Select a level</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
        <label className="block text-sm">How would you contribute?<textarea className={`${field} mt-1`} rows={4} maxLength={2000} value={contribution} onChange={event => setContribution(event.target.value)} required /></label>
        <label className="block text-sm">Portfolio URL <span className="text-muted-foreground">(optional, HTTPS)</span><input type="url" className={`${field} mt-1`} maxLength={1000} value={portfolio} onChange={event => setPortfolio(event.target.value)} /></label>
        <p className="text-xs text-muted-foreground">Team managers can read your application. Avoid sharing private contact details.</p>
        <button disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{busy ? "Sending…" : "Send application"}</button>
      </form>
    </div>
  </div>;
}
