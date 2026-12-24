import { useState, type FormEvent } from "react";
import type { AtlasOperationStatus as Operation } from "@/lib/atlas/requestIdentity";
import { canRetryAtlasOperation } from "@/lib/atlas/operationRecovery";

export type AtlasRecoveredRequest = {
  id: string;
  loading: boolean;
  error: string | null;
  operation: Operation | null;
};

export function AtlasOperationStatus({ operations, loading, error, recovery, onRefresh, onForget, onRecover }: {
  operations: Operation[];
  loading: boolean;
  error: string | null;
  recovery: AtlasRecoveredRequest | null;
  onRefresh: () => void;
  onForget: (operationId: string) => void;
  onRecover: (operationId: string) => void;
}) {
  const [requestId, setRequestId] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onRecover(requestId);
  };
  return <details className="border-b border-atlas-border px-4 py-2 text-xs text-atlas-muted">
    <summary className="cursor-pointer">Recent request status</summary>
    <p className="mt-2">Accounting status does not confirm that an answer was delivered. Pending or uncertain requests are not automatically resent.</p>
    <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={submit}>
      <label className="flex flex-col gap-1" htmlFor="atlas-recover-request-id">Request ID from any device
        <input id="atlas-recover-request-id" className="rounded border border-atlas-border bg-transparent p-1 text-atlas-foreground" value={requestId} onChange={(event) => setRequestId(event.target.value)} autoComplete="off" maxLength={80} />
      </label>
      <button type="submit" className="underline" disabled={recovery?.loading}>Recover status</button>
    </form>
    {recovery && <div className="mt-2" role="status" aria-live="polite">
      {recovery.loading ? "Checking request status..." : recovery.error ? recovery.error : recovery.operation ? <>
        <p>Recovered request <span className="select-all">{recovery.operation.operation_id}</span>: {recovery.operation.accounting_status}.</p>
        <p>This is accounting status only. A lost answer cannot be retrieved here, and this check never resends the request.</p>
      </> : "Request not found or unavailable for this account."}
    </div>}
    <button type="button" className="mt-2 underline" disabled={loading} onClick={onRefresh}>
      {loading ? "Checking…" : "Refresh status"}
    </button>
    {error && <p role="alert">{error}</p>}
    {!loading && !error && operations.length === 0 && <p>No recent requests.</p>}
    {operations.length > 0 && <ul className="mt-2 max-h-40 overflow-auto space-y-1">
      {operations.map((operation) => <li key={operation.operation_id}>
        {operation.kind.replace(/_/g, " ")} · {operation.accounting_status} · {new Date(operation.created_at).toLocaleString()} · <span className="select-all">{operation.operation_id}</span>
        <button type="button" className="ml-2 underline" onClick={() => onRecover(operation.operation_id)}>Recover status</button>
        {operation.kind.startsWith("studyflow_") && canRetryAtlasOperation(operation) && <button type="button" className="ml-2 underline" onClick={() => onForget(operation.operation_id)}>Allow a new attempt</button>}
      </li>)}
    </ul>}
  </details>;
}
