import type { AtlasOperationStatus as Operation } from "@/lib/atlas/requestIdentity";

export function AtlasOperationStatus({ operations, loading, error, onRefresh, onForget }: {
  operations: Operation[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onForget: (operationId: string) => void;
}) {
  return <details className="border-b border-atlas-border px-4 py-2 text-xs text-atlas-muted">
    <summary className="cursor-pointer">Recent request status</summary>
    <p className="mt-2">Accounting status does not confirm that an answer was delivered. Pending or uncertain requests are not automatically resent.</p>
    <button type="button" className="mt-2 underline" disabled={loading} onClick={onRefresh}>
      {loading ? "Checking…" : "Refresh status"}
    </button>
    {error && <p role="alert">{error}</p>}
    {!loading && !error && operations.length === 0 && <p>No recent requests.</p>}
    {operations.length > 0 && <ul className="mt-2 max-h-40 overflow-auto space-y-1">
      {operations.map((operation) => <li key={operation.operation_id}>
        {operation.kind.replace(/_/g, " ")} · {operation.accounting_status} · {new Date(operation.created_at).toLocaleString()} · <span className="select-all">{operation.operation_id}</span>
        {operation.kind.startsWith("studyflow_") && operation.accounting_status !== "settled" && <button type="button" className="ml-2 underline" onClick={() => onForget(operation.operation_id)}>Allow a new attempt</button>}
      </li>)}
    </ul>}
  </details>;
}
