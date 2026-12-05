import assert from "node:assert/strict";
import { test } from "node:test";
import { createPendingAtlasRequests, parseAtlasOperationStatuses } from "../src/lib/atlas/requestIdentity";

test("a failed logical request retains its key and completion allows a new request", async () => {
  let next = 0;
  const requests = createPendingAtlasRequests(() => `00000000-0000-4000-8000-${String(++next).padStart(12, "0")}`);
  const key = JSON.stringify(["learner-a", "branch-a", "assess", "evidence-a"]);
  const first = await requests.forOperation(key);
  assert.equal(await requests.forOperation(key), first);
  assert.notEqual(await requests.forOperation(JSON.stringify(["learner-b", "branch-a", "assess", "evidence-a"])), first);
  await requests.complete(key, "stale-id");
  assert.equal(await requests.forOperation(key), first);
  await requests.complete(key, first);
  assert.notEqual(await requests.forOperation(key), first);
});

test("browser restart keeps only an opaque ID and hashed descriptor", async () => {
  const saved = new Map<string, string>();
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  } });
  try {
    const key = JSON.stringify(["account", "branch", "generate", "private synthetic instruction"]);
    const first = await createPendingAtlasRequests(() => "00000000-0000-4000-8000-000000000001").forOperation(key);
    const restored = await createPendingAtlasRequests(() => "00000000-0000-4000-8000-000000000002").forOperation(key);
    assert.equal(restored, first);
    assert.doesNotMatch(JSON.stringify([...saved]), /private synthetic instruction|account|branch/);
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("operation status is validated and only represents accounting state", () => {
  const row = { operation_id: "synthetic-1", kind: "chat", created_at: "2026-12-05T12:00:00Z", accounting_status: "uncertain" };
  assert.deepEqual(parseAtlasOperationStatuses([row]), [row]);
  assert.throws(() => parseAtlasOperationStatuses([{ ...row, accounting_status: "delivered" }]));
  assert.throws(() => parseAtlasOperationStatuses([{ ...row, created_at: "invalid" }]));
  assert.throws(() => parseAtlasOperationStatuses(null));
});
