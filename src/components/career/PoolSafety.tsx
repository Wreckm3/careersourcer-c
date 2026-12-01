import { useEffect, useState } from "react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { toast } from "sonner";

const reasons = [
  ["harassment", "Harassment or bullying"],
  ["scam", "Scam or fraud"],
  ["inappropriate_content", "Inappropriate content"],
  ["unsafe_contact", "Unsafe contact or personal information"],
  ["impersonation", "Impersonation"],
  ["other", "Other safety concern"],
] as const;
type Reason = typeof reasons[number][0];
type Block = { blocked_id: string; label: string };

export function usePoolReporting(userId: string | undefined) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase.from("pool_moderation_settings").select("reporting_enabled").eq("id", true).single().then(({ data, error }) => {
      if (active) setEnabled(!error && data?.reporting_enabled === true);
    }, () => { if (active) setEnabled(false); });
    return () => { active = false; };
  }, [userId]);
  return enabled;
}

export function PoolSafetyActions({ userId, targetId, label, reporting, onChanged }: { userId: string; targetId: string; label: string; reporting: boolean; onChanged: () => Promise<void> }) {
  const [showReport, setShowReport] = useState(false);
  const [reason, setReason] = useState<Reason>("harassment");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const block = async () => {
    if (busy || !window.confirm("Hide this learner from your Pool discovery and hide your card from them? Existing team memberships and messages are not affected.")) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("pool_blocks").insert({ blocker_id: userId, blocked_id: targetId, label: label.trim().slice(0, 60) || "Learner" });
      if (error) throw error;
      toast.success("Learner hidden from Pool discovery.");
      await onChanged();
    } catch { toast.error("Couldn't hide the learner. Refresh and try again."); }
    finally { setBusy(false); }
  };
  const report = async () => {
    if (busy || !reporting || sent) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("pool_reports").insert({ reporter_id: userId, target_id: targetId, reason });
      if (error) {
        toast.error(error.code === "23505" ? "You already have an open report for this learner." : error.message === "POOL_REPORT_DAILY_LIMIT" ? "Daily reporting limit reached. Contact a trusted adult or emergency services if you are in immediate danger." : "Couldn't record the report. Reporting may be unavailable.");
        return;
      }
      setSent(true); setShowReport(false);
      toast.success("Report recorded for review. This does not automatically suspend anyone.");
    } catch { toast.error("Couldn't record the report."); }
    finally { setBusy(false); }
  };
  return <div className="mt-3 border-t border-border pt-3 space-y-2">
    <div className="flex flex-wrap gap-3 text-xs">
      <button type="button" className="font-medium underline" disabled={busy} onClick={() => void block()}>Hide from Pool</button>
      {reporting && <button type="button" className="font-medium underline" disabled={busy || sent} onClick={() => setShowReport(v => !v)}>{sent ? "Report recorded" : "Report profile"}</button>}
    </div>
    {showReport && reporting && <div className="space-y-2">
      <label className="block text-sm">Reason for reporting<select value={reason} disabled={busy} onChange={e => setReason(e.target.value as Reason)} className="mt-1 block w-full rounded-lg border border-border bg-background p-2">{reasons.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <p className="text-xs text-muted-foreground">Report genuine safety concerns. If you also want to hide this learner, report first. Reports are not an emergency service.</p>
      <button type="button" disabled={busy} onClick={() => void report()} className="rounded-lg bg-primary px-3 py-2 text-xs text-primary-foreground">Submit report</button>
    </div>}
  </div>;
}

export function PoolSafetySettings({ userId, reporting, onChanged }: { userId: string; reporting: boolean; onChanged: () => Promise<void> }) {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.from("pool_blocks").select("blocked_id,label").eq("blocker_id", userId).order("created_at", { ascending: false }).range(0, 999).then(({data,error}) => {
      if (!active) return;
      setFailed(Boolean(error)); setBlocks(data ?? []); setLoading(false);
    }, () => { if (active) { setFailed(true); setLoading(false); } });
    return () => { active = false; };
  }, [userId]);
  const unblock = async (id: string) => {
    if (busy || !window.confirm("Remove this Pool hiding preference? Their card may become visible again.")) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("pool_blocks").delete().eq("blocker_id", userId).eq("blocked_id", id);
      if (error) throw error;
      setBlocks(rows => rows.filter(row => row.blocked_id !== id));
      await onChanged();
    } catch { toast.error("Couldn't remove this hiding preference."); }
    finally { setBusy(false); }
  };
  return <section className="mb-6 rounded-xl border border-border bg-card p-4 text-sm space-y-2" aria-label="Pool safety">
    <h2 className="font-semibold">Stay safe in the Pool</h2>
    <p className="text-muted-foreground">Keep personal contact details private. Do not pressure, harass, impersonate or scam other learners. Hiding a learner affects Pool discovery only; it does not remove existing shared team access or messages.</p>
    {!reporting && <p className="text-muted-foreground">Profile reporting is not open yet. Do not use the Pool for urgent safety help. Tell a trusted adult or contact appropriate local emergency services if someone is in immediate danger.</p>}
    <details><summary className="cursor-pointer font-medium">Hidden learners</summary>
      {loading ? <p>Loading…</p> : failed ? <p>Couldn't load hidden learners. Refresh the page.</p> : blocks.length === 0 ? <p>None</p> : <ul className="space-y-2 mt-2">{blocks.map(row => <li key={row.blocked_id} className="flex flex-wrap items-center justify-between gap-2"><span className="break-all">{row.label}</span><button type="button" className="underline" disabled={busy} onClick={() => void unblock(row.blocked_id)}>Unhide</button></li>)}</ul>}
      {blocks.length >= 1000 && <p>Only the first 1,000 entries are shown.</p>}
    </details>
  </section>;
}
