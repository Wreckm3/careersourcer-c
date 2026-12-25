import type { AtlasConversationRole } from "./conversationHistory";

export type AtlasPendingMessage = {
  userId: string;
  conversationId: string;
  role: AtlasConversationRole;
  content: string;
  idempotencyKey: string;
  attempts: number;
  nextAttemptAt: number;
  leaseId?: string;
  leaseExpiresAt?: number;
};

const DB_NAME = "careersourcer-atlas-history";
const STORE = "pending-messages";
const keyFor = (message: Pick<AtlasPendingMessage, "userId" | "conversationId" | "idempotencyKey">) =>
  `${message.userId}:${message.conversationId}:${message.idempotencyKey}`;

/**
 * A deliberately small IndexedDB outbox. Messages are retained until the
 * server confirms the idempotent append; account id is part of every key so a
 * later login cannot replay another learner's transcript.
 */
export function createAtlasConversationOutbox() {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const open = () => {
    if (typeof indexedDB === "undefined") return Promise.reject(new Error("Persistent browser storage is unavailable."));
    dbPromise ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "key" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not open the Atlas outbox."));
    });
    return dbPromise;
  };
  const transact = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      let result: T;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error ?? new Error("Atlas outbox operation failed."));
      transaction.oncomplete = () => resolve(result!);
      transaction.onerror = () => reject(transaction.error ?? new Error("Atlas outbox transaction failed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Atlas outbox transaction was aborted."));
    });
  };
  return {
    async put(message: Omit<AtlasPendingMessage, "attempts" | "nextAttemptAt">) {
      const key = keyFor(message);
      await transact("readwrite", store => store.put({ ...message, key, attempts: 0, nextAttemptAt: Date.now() }));
    },
    async remove(message: Pick<AtlasPendingMessage, "userId" | "conversationId" | "idempotencyKey">) {
      await transact("readwrite", store => store.delete(keyFor(message)));
    },
    async list(userId: string): Promise<AtlasPendingMessage[]> {
      const db = await open();
      return new Promise((resolve, reject) => {
        const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
        request.onsuccess = () => resolve((request.result as Array<AtlasPendingMessage & { key: string }>)
          .filter(message => message.userId === userId).sort((a, b) => a.nextAttemptAt - b.nextAttemptAt));
        request.onerror = () => reject(request.error ?? new Error("Could not read the Atlas outbox."));
      });
    },
    async defer(message: AtlasPendingMessage) {
      const attempts = message.attempts + 1;
      const delay = Math.min(60_000, 1_000 * 2 ** Math.min(attempts, 6));
      await transact("readwrite", store => store.put({ ...message, key: keyFor(message), attempts, nextAttemptAt: Date.now() + delay }));
    },
  };
}
