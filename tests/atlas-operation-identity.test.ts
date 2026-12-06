import assert from "node:assert/strict";
import { test } from "node:test";
import { atlasOperationKind, atlasOperationPayloadHash } from "../supabase/functions/_shared/atlas/operationIdentity.ts";

test("operation fingerprint binds the immutable validated payload and ignores only request ID", async () => {
  const base = { requestId: "first", messages: [{ role: "user", content: "synthetic" }], feature: "mentorship" };
  const fingerprint = await atlasOperationPayloadHash(base);
  assert.match(fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(fingerprint, await atlasOperationPayloadHash({ feature: "mentorship", messages: base.messages, requestId: "other" }));
  assert.notEqual(fingerprint, await atlasOperationPayloadHash({ ...base, messages: [{ role: "user", content: "changed" }] }));
  assert.notEqual(fingerprint, await atlasOperationPayloadHash({ ...base, feature: "memory" }));
  assert.equal(atlasOperationKind({}), "chat");
  assert.equal(atlasOperationKind({ teamTaskId: "task" }), "team_task");
  assert.equal(atlasOperationKind({ studyFlowOperation: "assess" }), "studyflow_assess");
});
