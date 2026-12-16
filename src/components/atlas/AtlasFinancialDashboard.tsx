import {
  formatMicroKes,
  remainingMicroKes,
  type FounderSnapshot,
} from "@/lib/atlas/founderControls";

export function AtlasFinancialDashboard({ snapshot }: { snapshot: FounderSnapshot }) {
  const monthlyHeadroom = remainingMicroKes(
    snapshot.global_monthly_budget_micro_kes,
    snapshot.global_monthly_committed_micro_kes,
  );
  const monthlyCapExceeded = BigInt(snapshot.global_monthly_committed_micro_kes) > BigInt(snapshot.global_monthly_budget_micro_kes);

  return (
    <>
      <section className="space-y-2 rounded-xl border border-border bg-background/40 p-4">
        <h2 className="font-semibold">Generation reservation status</h2>
        <p className="text-sm font-medium">{snapshot.emergency_shutdown ? "Paused by financial controls" : "Emergency pause is not set"}</p>
        <p className="text-xs text-muted-foreground">The UTC monthly commitment ceiling is checked before a new wallet reservation or provider dispatch. In-flight requests may still finish after a pause.</p>
        {snapshot.last_pause_at && <p className="text-xs text-muted-foreground">Last recorded pause: {new Date(snapshot.last_pause_at).toLocaleString()}</p>}
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Atlas financial safeguards">
        {([
          ["Today: accounted budget", snapshot.daily_accounted_micro_kes],
          ["Global daily reservation limit", snapshot.global_daily_budget_micro_kes],
          ["Individual daily reservation limit", snapshot.individual_daily_budget_micro_kes],
          ["Monthly commitment ceiling", snapshot.global_monthly_budget_micro_kes],
          ["Monthly committed", snapshot.global_monthly_committed_micro_kes],
          ["Monthly cap headroom", monthlyHeadroom],
          ["Month: token-priced usage (not invoiced)", snapshot.monthly_priced_micro_kes],
          ["Month: legacy estimates", snapshot.monthly_legacy_estimate_micro_kes],
          ["Outstanding held or uncertain (all ages)", snapshot.outstanding_micro_kes],
        ] as const).map(([label, amount]) => (
          <div key={label} className="rounded-xl border border-border bg-background p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 break-words text-xl font-semibold tabular-nums">{formatMicroKes(amount)}</p>
          </div>
        ))}
      </section>

      <section className="space-y-2 rounded-xl border border-border p-4 text-sm">
        <h2 className="font-semibold">Requests and reconciliation</h2>
        <p>Requests this month: {snapshot.monthly_requests}</p>
        <p>Failed this month: {snapshot.monthly_failed_count}</p>
        <p>Settled credits this month: {snapshot.monthly_settled_credits}</p>
        <p>Unresolved reserved requests: {snapshot.reserved_count}</p>
        <p>Uncertain requests: {snapshot.uncertain_count}</p>
        <p>Reservation overruns this month: {snapshot.monthly_overrun_count}</p>
        {monthlyCapExceeded && <p role="alert" className="font-medium text-destructive">Committed reservations exceed the current monthly ceiling. New reservations remain blocked until a trusted database administrator resolves the discrepancy.</p>}
        <p className="text-xs text-muted-foreground">Snapshot: {new Date(snapshot.captured_at).toLocaleString()} · Accounting boundary: {snapshot.timezone}. Token-priced amounts use reported usage and the rate snapshot saved before dispatch. Figures are internal estimates, not invoice reconciliation or profit. Outstanding amounts can overlap with monthly figures.</p>
      </section>
    </>
  );
}
