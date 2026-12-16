import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LayoutDashboard, RefreshCw } from "lucide-react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { useAuth } from "@/hooks/useAuth";
import {
  isFounderAnalyticsAllowed,
  parseFounderAnalyticsSnapshot,
  type FounderAnalyticsSnapshot,
} from "@/lib/atlas/founderAnalytics";

const date = (value: string | null) => value ? new Date(value).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi" }) : "—";

function FounderButtonForUser({ userId }: { userId: string }) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let alive = true;
    setAllowed(false);
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("founder_analytics_allowed");
        if (alive && isFounderAnalyticsAllowed(data, error)) setAllowed(true);
      } catch { /* fail closed */ }
    })();
    return () => { alive = false; };
  }, [userId]);
  if (!allowed) return null;
  return <Link to="/atlas/founder" className="mb-6 inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Founder dashboard</Link>;
}
export function FounderDashboardButton() {
  const { user } = useAuth();
  return user ? <FounderButtonForUser key={user.id} userId={user.id} /> : null;
}

export function FounderLearnerAnalytics() {
  const [snapshot, setSnapshot] = useState<FounderAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState("");
  useEffect(() => {
    let alive = true;
    setSnapshot(null);
    setLoading(true);
    setError(false);
    void (async () => {
      try {
        const result = await supabase.rpc("founder_analytics_snapshot", { _offset: page * 50 });
        if (result.error) throw result.error;
        const parsed = parseFounderAnalyticsSnapshot(result.data);
        if (alive) setSnapshot(parsed);
      } catch { if (alive) setError(true); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [page, revision]);
  const refresh = () => { setSnapshot(null); setLoading(true); setRevision(v => v + 1); };
  const move = (next: number) => { setSnapshot(null); setLoading(true); setPage(next); };
  return <section className="space-y-5 rounded-xl border border-border bg-card p-4 sm:p-6" aria-labelledby="founder-analytics-title">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Founder only</p><h2 id="founder-analytics-title" className="mt-1 text-2xl font-bold">Learner analytics</h2><p className="mt-1 text-sm text-muted-foreground">Live records, excluding Founder accounts. No private chat content or contact details.</p></div>
      <button type="button" disabled={loading} onClick={refresh} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh</button>
    </header>
    {loading && <p role="status" className="text-sm">Loading authorized analytics…</p>}
    {error && <p role="alert" className="text-sm text-destructive">Analytics unavailable or founder access not authorized.</p>}
    {snapshot && !loading && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{([
        ["Registered learners", snapshot.registered_learners], ["New · 7 days", snapshot.new_learners_7d], ["Learning signals · 7 days", snapshot.learning_signal_7d], ["Atlas learners · 7 days", snapshot.atlas_learners_7d], ["Completed sessions", snapshot.completed_sessions], ["Learners with completions", snapshot.learners_with_completion], ["Active beta access", snapshot.active_beta], ["Active paid plans", snapshot.active_paid], ["Beta users with active paid plan", snapshot.beta_with_active_paid], ["Teams (all)", snapshot.teams], ["Projects (all)", snapshot.projects]
      ] as const).map(([label, value]) => <div key={label} className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value.toLocaleString()}</p></div>)}</div>
      <p className="text-xs text-muted-foreground">Learning signals count progress updates or settled Atlas requests, not site visits or retention. Beta users with paid plans is an overlap, not a conversion rate. Session counts are saved completions, not independently verified mastery.</p>
      <div className="space-y-3"><h3 className="font-semibold">Selected learning paths</h3>{snapshot.paths.length === 0 ? <p className="text-sm text-muted-foreground">No learner paths recorded.</p> : snapshot.paths.map(p => <div key={p.path} className="space-y-1"><div className="flex justify-between gap-3 text-sm"><span className="break-all">{p.path}</span><span className="tabular-nums">{p.learners}</span></div><progress className="h-2 w-full accent-primary" value={p.learners} max={Math.max(1,snapshot.registered_learners)} aria-label={`${p.path}: ${p.learners} learners`} /></div>)}</div>
      <div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Individual learner progress</h3><input value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter learners on current page" placeholder="Filter this page" className="rounded-md border border-border bg-background px-3 py-2 text-sm" /></div>
      <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[920px] text-left text-sm"><thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{["Learner","Path","Sessions","Streak","Atlas requests","Assessments","Last learning signal","Access"].map(label => <th scope="col" key={label} className="p-3 font-medium">{label}</th>)}</tr></thead><tbody>{snapshot.learners.filter(l => `${l.learner} ${l.selected_path ?? ""}`.toLowerCase().includes(filter.toLowerCase())).map(l => <tr key={l.id} className="border-t border-border"><td className="p-3 font-medium">{l.learner}</td><td className="p-3">{l.selected_path ?? "Not selected"}</td><td className="p-3 tabular-nums">{l.sessions}</td><td className="p-3 tabular-nums">{l.streak}</td><td className="p-3 tabular-nums">{l.atlas_requests}</td><td className="p-3 tabular-nums">{l.assessments}</td><td className="p-3">{date(l.last_learning_signal)}</td><td className="p-3">{l.paid_active ? `Paid · ${l.tier}` : l.beta_active ? `Beta · until ${date(l.trial_expires_at)}` : "Free / inactive"}</td></tr>)}</tbody></table></div>
      {snapshot.learners.length === 0 && <p className="text-sm text-muted-foreground">No learners on this page.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><button type="button" disabled={page===0} onClick={() => move(page-1)} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {page+1} of {Math.max(1,Math.ceil(snapshot.registered_learners/50))}</span><button type="button" disabled={(page+1)*50>=snapshot.registered_learners} onClick={() => move(page+1)} className="rounded border px-3 py-2 disabled:opacity-40">Next</button></div></div>
      <p className="text-xs text-muted-foreground">Snapshot: {new Date(snapshot.captured_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} EAT. Analytics reads are audited.</p>
    </>}
  </section>;
}
