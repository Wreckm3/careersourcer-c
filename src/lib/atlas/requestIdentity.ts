/** Keep an idempotency key until a logical operation is known to have completed. */
export function createPendingAtlasRequests(makeId: () => string = () => crypto.randomUUID()) {
  const pending = new Map<string, string>();
  return {
    forOperation(key: string): string {
      const existing = pending.get(key);
      if (existing) return existing;
      const id = makeId();
      pending.set(key, id);
      return id;
    },
    complete(key: string, id: string): void {
      if (pending.get(key) === id) pending.delete(key);
    },
  };
}
