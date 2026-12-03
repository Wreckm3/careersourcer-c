import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { submitTeamApplication, validateTeamApplication, type TeamApplicationInput } from "@/lib/collaboration/recruitment";
import type { CollaborationTeam } from "@/lib/collaboration/workspaces";

const field = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";
const action = "rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const primary = "rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Please try again.";
const experiences = ["beginner", "intermediate", "advanced"] as const;
type PublicTeam = Pick<CollaborationTeam, "id" | "name" | "description" | "learning_branch" | "public_project_summary" | "required_skills" | "recruitment_roles" | "experience_requirements" | "recruitment_open" | "application_instructions">;

export function RecruitmentDiscover({ userId }: { userId: string }) {
  const [params, setParams] = useSearchParams();
  const [teams, setTeams] = useState<PublicTeam[]>([]);
  const [memberships, setMemberships] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [selected, setSelected] = useState<PublicTeam | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("");
  const [skill, setSkill] = useState("");
  const [role, setRole] = useState("");
  const [experience, setExperience] = useState("");
  const [availability, setAvailability] = useState("");
  const opener = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(false);
    const [teamResult, memberResult, requestResult] = await Promise.all([
      supabase.from("teams").select("id,name,description,learning_branch,public_project_summary,required_skills,recruitment_roles,experience_requirements,recruitment_open,application_instructions").eq("is_discoverable", true).order("created_at", { ascending: false }).limit(100),
      supabase.from("team_members").select("team_id").eq("user_id", userId).eq("status", "active"),
      supabase.from("team_join_requests").select("team_id,expires_at").eq("requester_id", userId).eq("status", "pending"),
    ]);
    if (teamResult.error || memberResult.error || requestResult.error) { setError(true); setLoading(false); return; }
    setTeams(teamResult.data); setMemberships(memberResult.data.map(item => item.team_id));
    setPending(requestResult.data.filter(item => Date.parse(item.expires_at) > Date.now()).map(item => item.team_id));
    setLoading(false);
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  const branches = useMemo(() => [...new Set(teams.map(team => team.learning_branch).filter(Boolean))].sort(), [teams]);
  const skills = useMemo(() => [...new Set(teams.flatMap(team => team.required_skills))].sort(), [teams]);
  const roles = useMemo(() => [...new Set(teams.flatMap(team => team.recruitment_roles))].sort(), [teams]);
  const filtered = teams.filter(team => team.name.toLowerCase().includes(search.trim().toLowerCase())
    && (!branch || team.learning_branch === branch) && (!skill || team.required_skills.includes(skill))
    && (!role || team.recruitment_roles.includes(role))
    && (!experience || team.experience_requirements.includes(experience))
    && (!availability || (availability === "open") === team.recruitment_open));
  const profileId = params.get("team");
  const profile = teams.find(team => team.id === profileId);
  const showProfile = (teamId?: string) => {
    const next = new URLSearchParams(params);
    if (teamId) next.set("team", teamId); else next.delete("team");
    setParams(next);
  };
  const stateFor = (team: PublicTeam) => memberships.includes(team.id) ? "Member" : pending.includes(team.id) ? "Application pending" : !team.recruitment_open ? "Closed" : !team.recruitment_roles.length ? "No roles listed" : "Apply to join";
  const apply = (team: PublicTeam, target: HTMLElement) => { opener.current = target; setSelected(team); };
  const applyButton = (team: PublicTeam) => <button type="button" className={primary} disabled={stateFor(team) !== "Apply to join"} onClick={event => apply(team, event.currentTarget)}>{stateFor(team)}</button>;

  return <section className="mx-auto w-full max-w-5xl p-4 sm:p-6" aria-label="Discover teams">
    {loading ? <p role="status" className="text-sm text-muted-foreground">Loading teams…</p> : error ? <p role="alert" className="text-sm">Could not load teams. <button className="text-primary underline" onClick={() => void load()}>Try again</button></p> : profileId ? profile ? <div>
      <button type="button" className={action} onClick={() => showProfile()}>Back to teams</button>
      <article className="mt-4 rounded-xl border border-border bg-card p-5">
        <div className="flex items-start gap-3"><span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary/10 font-semibold text-primary">{profile.name.slice(0, 2).toUpperCase()}</span><div><h2 className="text-xl font-semibold">{profile.name}</h2><p className="text-sm text-muted-foreground">{profile.learning_branch || "Team"} · {profile.recruitment_open ? "Open to applications" : "Applications closed"}</p></div></div>
        <PublicDetails team={profile} />
        <div className="mt-5">{applyButton(profile)}</div>
      </article>
    </div> : <div role="alert"><p>That team is unavailable or no longer discoverable.</p><button type="button" className={`${action} mt-3`} onClick={() => showProfile()}>Back to teams</button></div> : <>
      <div className="mb-4"><h2 className="text-xl font-semibold">Discover teams</h2><p className="mt-1 text-sm text-muted-foreground">Find a group building something together.</p></div>
      <div className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs">Team name<input className={`${field} mt-1`} value={search} onChange={event => setSearch(event.target.value)} /></label>
        <Filter label="Learning branch" value={branch} setValue={setBranch} values={branches} />
        <Filter label="Skill" value={skill} setValue={setSkill} values={skills} />
        <Filter label="Role" value={role} setValue={setRole} values={roles} />
        <Filter label="Experience level" value={experience} setValue={setExperience} values={[...experiences]} />
        <label className="text-xs">Recruitment<select className={`${field} mt-1`} value={availability} onChange={event => setAvailability(event.target.value)}><option value="">All teams</option><option value="open">Open</option><option value="closed">Closed</option></select></label>
      </div>
      {!filtered.length ? <p className="text-sm text-muted-foreground">No teams match your filters.</p> : <div className="grid gap-3 md:grid-cols-2">{filtered.map(team => <article key={team.id} className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-start gap-3"><span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 font-semibold text-primary">{team.name.slice(0, 2).toUpperCase()}</span><div className="min-w-0"><h3 className="break-words font-semibold">{team.name}</h3><p className="text-xs text-muted-foreground">{team.learning_branch || "Team"} · {team.recruitment_open ? "Open to applications" : "Applications closed"}</p></div></div>
        {team.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{team.description}</p>}
        {team.public_project_summary && <p className="mt-2 break-words text-sm">{team.public_project_summary}</p>}
        <p className="mt-3 text-xs text-muted-foreground">Skills: {team.required_skills.join(", ") || "Not specified"}</p><p className="mt-1 text-xs text-muted-foreground">Roles: {team.recruitment_roles.join(", ") || "Not listed"}</p><p className="mt-1 text-xs text-muted-foreground">Experience: {team.experience_requirements.join(", ") || "Not specified"}</p>
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={action} onClick={() => showProfile(team.id)}>View team</button>{applyButton(team)}</div>
      </article>)}</div>}
      {teams.length === 100 && <p className="mt-4 text-xs text-muted-foreground">Showing the 100 most recently created discoverable teams.</p>}
    </>}
    {selected && <ApplicationForm key={selected.id} team={selected} onClose={() => setSelected(null)} restoreFocus={() => opener.current?.focus()} onSubmitted={() => { setSelected(null); void load(); }} />}
  </section>;
}

function Filter({ label, value, setValue, values }: { label: string; value: string; setValue: (value: string) => void; values: string[] }) {
  return <label className="text-xs">{label}<select className={`${field} mt-1`} value={value} onChange={event => setValue(event.target.value)}><option value="">All</option>{values.map(item => <option key={item} value={item}>{item}</option>)}</select></label>;
}

function PublicDetails({ team }: { team: PublicTeam }) {
  const details = [["About", team.description], ["Public project", team.public_project_summary], ["Roles", team.recruitment_roles.join(", ")], ["Skills needed", team.required_skills.join(", ")], ["Experience requirements", team.experience_requirements.join(", ")], ["Application instructions", team.application_instructions]];
  return <dl className="mt-5 space-y-4">{details.filter(([, value]) => value).map(([title, value]) => <div key={title}><dt className="text-sm font-semibold">{title}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{value}</dd></div>)}</dl>;
}

function ApplicationForm({ team, onClose, onSubmitted, restoreFocus }: { team: PublicTeam; onClose: () => void; onSubmitted: () => void; restoreFocus: () => void }) {
  const [input, setInput] = useState<TeamApplicationInput>({ teamId: team.id, role: "", skills: "", experience: "", contribution: "", motivation: "", portfolio: "", projectExperience: "", availability: "" });
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (key: keyof TeamApplicationInput, value: string) => setInput(current => ({ ...current, [key]: value }));
  const review = (event: FormEvent) => { event.preventDefault(); try { validateTeamApplication(input); setError(""); setPreview(true); } catch (reason) { setError(errorMessage(reason)); } };
  const submit = async () => { if (busy) return; setBusy(true); setError(""); try { await submitTeamApplication(input); toast.success("Application sent"); onSubmitted(); } catch (reason) { setError(errorMessage(reason)); } finally { setBusy(false); } };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(); }} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl motion-reduce:animate-none">
    <DialogTitle>Apply to {team.name}</DialogTitle><DialogDescription>Team managers can read your application. Avoid sharing private contact details.</DialogDescription>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {preview ? <div className="space-y-3 text-sm"><h3 className="font-semibold">Review your application</h3><dl className="space-y-2">{[["Role", input.role], ["Skills", input.skills], ["Experience", input.experience], ["Contribution", input.contribution], ["Motivation", input.motivation], ["Portfolio", input.portfolio], ["Project experience", input.projectExperience], ["Availability", input.availability]].filter(([, value]) => value.trim()).map(([label, value]) => <div key={label}><dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap break-words text-muted-foreground">{value}</dd></div>)}</dl><div className="flex gap-2"><button type="button" className={action} onClick={() => setPreview(false)} disabled={busy}>Edit</button><button type="button" className={primary} disabled={busy} onClick={() => void submit()}>{busy ? "Sending…" : "Submit application"}</button></div></div> : <form onSubmit={review} className="space-y-3">
      <label className="block text-sm">Preferred role<select className={`${field} mt-1`} value={input.role} onChange={event => change("role", event.target.value)} required><option value="">Select a role</option>{team.recruitment_roles.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="block text-sm">Skills <span className="text-xs text-muted-foreground">(comma separated)</span><input className={`${field} mt-1`} value={input.skills} onChange={event => change("skills", event.target.value)} maxLength={809} required /></label>
      <label className="block text-sm">Experience level<select className={`${field} mt-1`} value={input.experience} onChange={event => change("experience", event.target.value)} required><option value="">Select a level</option>{experiences.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="block text-sm">How would you contribute?<textarea className={`${field} mt-1`} rows={3} maxLength={2000} value={input.contribution} onChange={event => change("contribution", event.target.value)} required /></label>
      <label className="block text-sm">Why do you want to join?<textarea className={`${field} mt-1`} rows={3} maxLength={2000} value={input.motivation} onChange={event => change("motivation", event.target.value)} required /></label>
      <label className="block text-sm">Portfolio or GitHub URL (optional)<input type="url" className={`${field} mt-1`} maxLength={1000} value={input.portfolio} onChange={event => change("portfolio", event.target.value)} /></label>
      <label className="block text-sm">Project experience (optional)<textarea className={`${field} mt-1`} rows={2} maxLength={1000} value={input.projectExperience} onChange={event => change("projectExperience", event.target.value)} /></label>
      <label className="block text-sm">Availability (optional)<input className={`${field} mt-1`} maxLength={200} value={input.availability} onChange={event => change("availability", event.target.value)} /></label>
      <button className={primary}>Review application</button>
    </form>}
  </DialogContent></Dialog>;
}
