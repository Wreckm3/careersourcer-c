import assert from "node:assert/strict";
import { test } from "node:test";
import { createPendingAtlasRequests, parseAtlasOperationStatuses } from "../src/lib/atlas/requestIdentity";
import { createAtlasRecoveryGuard, recoverAtlasOperation } from "../src/lib/atlas/operationRecovery";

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

test("a request can be recovered by ID without generation or payload storage", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  const row = { operation_id: id, kind: "studyflow_assess", created_at: "2026-12-05T12:00:00Z", accounting_status: "uncertain" };
  let reads = 0;
  const status = await recoverAtlasOperation(id, async (requestedId) => {
    reads++;
    assert.equal(requestedId, id);
    return [{ ...row, unexpected_prompt: "never return this" }];
  });
  assert.deepEqual(status, row);
  assert.equal(reads, 1);
  // The authenticated RPC returns an empty array for another account or a
  // missing ID; recovery does not try to submit it for generation.
  assert.equal(await recoverAtlasOperation(id, async () => []), null);
  await assert.rejects(() => recoverAtlasOperation("malformed", async () => { throw new Error("unexpected lookup"); }), /valid request ID/);
  await assert.rejects(() => recoverAtlasOperation(id, async () => [{ ...row, operation_id: "00000000-0000-4000-8000-000000000002" }]), /Invalid request status/);
  await assert.rejects(() => recoverAtlasOperation(id, async () => [row, row]), /Invalid request status/);
});

test("operation recovery ignores stale results after selection or account switches", () => {
  const guard = createAtlasRecoveryGuard();
  guard.activate("account-a");
  const first = guard.begin("account-a");
  assert.equal(first(), true);
  const next = guard.begin("account-a");
  assert.equal(first(), false);
  assert.equal(next(), true);
  guard.activate("account-b");
  guard.activate("account-a");
  assert.equal(next(), false);
  const afterReload = createAtlasRecoveryGuard();
  afterReload.activate("account-a");
  assert.equal(afterReload.begin("account-a")(), true);
});
