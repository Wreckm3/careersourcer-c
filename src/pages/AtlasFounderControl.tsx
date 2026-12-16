import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { Button } from "@/components/ui/button";
import { AtlasBetaAccessManager } from "@/components/atlas/AtlasBetaAccessManager";
import { AtlasFinancialDashboard } from "@/components/atlas/AtlasFinancialDashboard";
import { FounderLearnerAnalytics } from "@/components/atlas/FounderLearnerAnalytics";
import { parseFounderSnapshot, type FounderSnapshot } from "@/lib/atlas/founderControls";

export default function AtlasFounderControl() {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-6 text-sm">Checking your session…</p>;
  if (!user) return <Link to="/auth" className="p-6 underline">Sign in</Link>;
  return <FounderConsole key={user.id} />;
}

function FounderConsole() {
  const [snapshot, setSnapshot] = useState<FounderSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pausing, setPausing] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSnapshot(null);
    setError(null);
    void (async () => {
      try {
        const result = await supabase.rpc("atlas_founder_control_snapshot");
        if (result.error) throw result.error;
        const parsed = parseFounderSnapshot(result.data);
        if (active) setSnapshot(parsed);
      } catch {
        if (active) setError("Operator access is unavailable or the snapshot could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [revision]);

  const pause = async () => {
    if (!snapshot || snapshot.emergency_shutdown || pausing || loading || confirmation !== "PAUSE") return;
    setPausing(true);
    setError(null);
    try {
      const result = await supabase.rpc("atlas_founder_pause_generation");
      if (result.error || result.data !== true) throw new Error("Pause could not be confirmed");
      setSnapshot(null);
      setConfirmation("");
      setRevision((value) => value + 1);
    } catch {
      setSnapshot(null);
      setError("Pause was not confirmed. Refresh to verify the server state.");
    } finally {
      setPausing(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-7xl space-y-5 px-4 py-8 text-foreground sm:px-6">
      <Link to="/atlas" className="text-sm text-muted-foreground underline">Back to Atlas</Link>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">Atlas Founder Control Centre</h1>
        <p className="text-sm text-muted-foreground">Operational estimates and emergency controls. Separate server-verified operator permission is required.</p>
      </header>
      <Button variant="outline" disabled={loading || pausing} onClick={() => { setConfirmation(""); setRevision((value) => value + 1); }}>Refresh snapshot</Button>
      {loading && <p role="status" className="text-sm">Loading the authorized snapshot…</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!loading && snapshot && (
        <>
          <FounderLearnerAnalytics />
          <AtlasBetaAccessManager />
          <AtlasFinancialDashboard snapshot={snapshot} />
          {!snapshot.emergency_shutdown && (
            <section className="space-y-3 rounded-xl border border-destructive/50 p-4">
              <h2 className="font-semibold">Emergency pause</h2>
              <p className="text-sm text-muted-foreground">Stop new Atlas reservations. Existing saved learning and already reserved requests are unaffected. Restoring generation requires a trusted database administrator after reviewing the financial configuration.</p>
              <label className="block text-sm">Type PAUSE to confirm
                <input className="mt-1 block w-full max-w-xs rounded-md border border-border bg-background p-2" autoComplete="off" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </label>
              <Button variant="destructive" disabled={confirmation !== "PAUSE" || pausing} onClick={() => void pause()}>{pausing ? "Requesting pause…" : "Pause new Atlas reservations"}</Button>
            </section>
          )}
        </>
      )}
    </main>
  );
}
