import { parseAtlasOperationStatuses, type AtlasOperationStatus } from "./requestIdentity";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only a previously claimed, authenticated operation may be recovered.
 * `readStatus` is the read-only status RPC; this path has no generation API. */
export async function recoverAtlasOperation(
  value: string,
  readStatus: (operationId: string) => Promise<unknown>,
): Promise<AtlasOperationStatus | null> {
  const operationId = value.trim();
  if (!UUID.test(operationId)) throw new Error("Enter a valid request ID.");
  const rows = parseAtlasOperationStatuses(await readStatus(operationId));
  if (rows.length === 0) return null;
  if (rows.length !== 1 || rows[0].operation_id !== operationId) {
    throw new Error("Invalid request status.");
  }
  const { operation_id, kind, created_at, accounting_status } = rows[0];
  return { operation_id, kind, created_at, accounting_status };
}

/** Ignore old lookups after another selection, sign-out, or account switch. */
export function createAtlasRecoveryGuard() {
  let account: string | null = null;
  let revision = 0;
  return {
    activate(userId: string | null) { account = userId; revision++; },
    begin(userId: string) {
      const ticket = ++revision;
      return () => account === userId && revision === ticket;
    },
  };
}
