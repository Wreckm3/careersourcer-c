import assert from "node:assert/strict";
import { test } from "node:test";
import { createPendingAtlasRequests } from "../src/lib/atlas/requestIdentity";

test("a failed logical request retains its key and completion allows a new request", () => {
  let next = 0;
  const requests = createPendingAtlasRequests(() => `fixture-${++next}`);
  const key = JSON.stringify(["learner-a", "branch-a", "assess", "evidence-a"]);
  const first = requests.forOperation(key);
  assert.equal(requests.forOperation(key), first);
  assert.notEqual(requests.forOperation(JSON.stringify(["learner-b", "branch-a", "assess", "evidence-a"])), first);
  requests.complete(key, "stale-id");
  assert.equal(requests.forOperation(key), first);
  requests.complete(key, first);
  assert.notEqual(requests.forOperation(key), first);
});
