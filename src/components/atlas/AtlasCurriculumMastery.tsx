import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import type { LearningTrack } from "@/lib/atlas/learningEngine";
import { readCurriculumMastery, type CurriculumMasteryResult } from "@/lib/atlas/curriculumMastery";

/** Parent keys this panel by learner, branch, version and roadmap revision, and
 * unmounts it during StudyFlow writes or whenever the pilot gate closes. */
export function AtlasCurriculumMastery({ userId, track }: { userId: string; track: LearningTrack }) {
  const [result, setResult] = useState<CurriculumMasteryResult | null>(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let generation = 0;
    const load = async () => {
      const request = ++generation;
      setResult(null);
      if (document.visibilityState === "hidden") return;
      const current = () => !cancelled && generation === request;
      try {
        const before = await supabase.auth.getSession();
        if (before.error || before.data.session?.user.id !== userId) throw new Error("Session changed");
        const catalog = await supabase.from("atlas_curriculum_modules")
          .select("branch_id,track_version,module_id,rubric,prerequisites")
          .eq("branch_id", track.branchId).eq("track_version", track.version);
        if (!current()) return;
        if (catalog.error) throw catalog.error;
        const snapshot = await supabase.rpc("atlas_curriculum_mastery_snapshot", {
          _branch_id: track.branchId, _track_version: track.version,
        });
        if (!current()) return;
        if (snapshot.error) throw snapshot.error;
        const after = await supabase.auth.getSession();
        if (after.error || after.data.session?.user.id !== userId) throw new Error("Session changed");
        if (current()) setResult(readCurriculumMastery(track, catalog.data, snapshot.data));
      } catch {
        if (current()) setResult({ kind: "unavailable" });
      }
    };
    const onVisibility = () => { void load(); };
    const onFocus = () => { void load(); };
    void load();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [userId, track, refresh]);

  return (
    <section aria-label="Reviewed curriculum progress" className="min-w-0 space-y-3 rounded-xl border border-atlas-border bg-atlas-surface/50 p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-atlas-accent">Curriculum review</p>
          <h2 className="mt-1 text-lg font-semibold text-atlas-foreground">Your skill progression</h2>
          <p className="mt-1 text-xs leading-5 text-atlas-muted">{track.title} · Version {track.version}</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={result === null} onClick={() => { setResult(null); setRefresh(n => n + 1); }}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Refresh
        </Button>
      </header>
      <div role="status" aria-live="polite" className="text-sm leading-6 text-atlas-muted">
        {result === null && <p>Checking saved curriculum review results…</p>}
        {result?.kind === "unregistered" && <p>Reviewed curriculum results are not available for this version yet. Continue with your StudyFlow practice.</p>}
        {result?.kind === "unavailable" && <p>Current curriculum results could not be verified. Refresh to try again. No mastery status is shown.</p>}
        {result?.kind === "ready" && <p><strong className="text-atlas-foreground">{result.entries.filter(e => e.state === "mastered").length} of {result.entries.length}</strong> modules have demonstrated the reviewed criteria and prerequisites in the saved snapshot.</p>}
      </div>
      {result?.kind === "ready" && <ul className="divide-y divide-atlas-border rounded-md border border-atlas-border">
        {result.entries.map(entry => {
          const mastered = entry.state === "mastered";
          const blocked = entry.state === "prerequisites_pending";
          const Icon = mastered ? CheckCircle2 : blocked ? Lock : Clock3;
          return <li key={entry.id} className="flex items-start gap-3 p-3">
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${mastered ? "text-atlas-accent" : "text-atlas-muted"}`} aria-hidden="true" />
            <div className="min-w-0 break-words">
              <p className="text-sm font-medium text-atlas-foreground">{entry.title}</p>
              <p className="text-xs text-atlas-muted">{mastered ? "Reviewed criteria met" : blocked ? "Prerequisites not yet verified" : "Not yet verified"}</p>
            </div>
          </li>;
        })}
      </ul>}
      <p className="text-xs leading-5 text-atlas-muted">This is a saved review snapshot, not a live result or a certificate. A new attempt, reassessment or roadmap change can invalidate a result. Atlas feedback and independent human review are separate. Viewing this panel uses no AI credits.</p>
    </section>
  );
}
