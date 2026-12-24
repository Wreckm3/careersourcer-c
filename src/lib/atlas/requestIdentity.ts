export type AtlasOperationStatus = {
  operation_id: string;
  kind: string;
  created_at: string;
  accounting_status: "pending" | "reserved" | "uncertain" | "settled" | "failed" | "released";
};

/** A retry is a new operation, never a replay of the original request ID. */
export function createAtlasRetryRequestId(
  originalRequestId: string,
  makeId: () => string = () => crypto.randomUUID(),
): string {
  let requestId = makeId();
  while (requestId === originalRequestId) requestId = makeId();
  return requestId;
}

/** Status is financial accounting, never proof that an answer was delivered. */
export function parseAtlasOperationStatuses(value: unknown): AtlasOperationStatus[] {
  if (!Array.isArray(value)) throw new Error("Atlas request status is unavailable.");
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid Atlas request status.");
    const row = item as Record<string, unknown>;
    if (typeof row.operation_id !== "string" || typeof row.kind !== "string" ||
      typeof row.created_at !== "string" || Number.isNaN(Date.parse(row.created_at)) ||
      typeof row.accounting_status !== "string" ||
      !["pending", "reserved", "uncertain", "settled", "failed", "released"].includes(row.accounting_status)) {
      throw new Error("Invalid Atlas request status.");
    }
    return row as AtlasOperationStatus;
  });
}

/**
 * Persist only a SHA-256 descriptor digest and opaque ID, never the prompt.
 * Descriptors must include the authenticated user ID. Browser storage is an
 * availability aid, not a cross-device or server-authoritative lock.
 */
export function createPendingAtlasRequests(makeId: () => string = () => crypto.randomUUID()) {
  const pending = new Map<string, string>();
  const digest = async (key: string) => {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const synchronized = async <T,>(hash: string, action: () => T | Promise<T>): Promise<T> => {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return navigator.locks.request(`atlas-operation:${hash}`, action);
    }
    return action();
  };
  const storageKey = (hash: string) => `atlas-operation:${hash}`;
  return {
    async forOperation(key: string): Promise<string> {
      const hash = await digest(key);
      return synchronized(hash, () => {
        let existing = pending.get(hash);
        try { existing = localStorage.getItem(storageKey(hash)) ?? existing; } catch { /* storage may be unavailable */ }
        if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
        const id = makeId();
        pending.set(hash, id);
        try { localStorage.setItem(storageKey(hash), id); } catch { /* in-memory fallback */ }
        return id;
      });
    },
    async complete(key: string, id: string): Promise<void> {
      const hash = await digest(key);
      await synchronized(hash, () => {
        if (pending.get(hash) === id) pending.delete(hash);
        try {
          if (localStorage.getItem(storageKey(hash)) === id) localStorage.removeItem(storageKey(hash));
        } catch { /* storage may be unavailable */ }
      });
    },
    /** Explicitly abandon only this browser's retry link; server records remain. */
    async forgetById(id: string): Promise<void> {
      const hashes = new Set<string>();
      for (const [hash, value] of pending) if (value === id) hashes.add(hash);
      try {
        for (let index = 0; index < localStorage.length; index++) {
          const key = localStorage.key(index);
          if (key && /^atlas-operation:[a-f0-9]{64}$/.test(key) && localStorage.getItem(key) === id) hashes.add(key.slice(16));
        }
      } catch { /* storage may be unavailable */ }
      for (const hash of hashes) await synchronized(hash, () => {
        if (pending.get(hash) === id) pending.delete(hash);
        try { if (localStorage.getItem(storageKey(hash)) === id) localStorage.removeItem(storageKey(hash)); } catch { /* storage may be unavailable */ }
      });
    },
  };
}
