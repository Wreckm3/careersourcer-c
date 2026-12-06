import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const url = process.env.ATLAS_LOCAL_DB_URL;
if (!url) throw new Error("ATLAS_LOCAL_DB_URL is required for Atlas operation concurrency tests");
const parsed = new URL(url);
if (!["postgres:", "postgresql:"].includes(parsed.protocol) ||
  !["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) ||
  parsed.search || parsed.hash || !parsed.port || !parsed.username || !/^\/[A-Za-z0-9_-]+$/.test(parsed.pathname)) {
  throw new Error("Operation concurrency tests require direct loopback PostgreSQL");
}
const env = {
  PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
  PGHOST: parsed.hostname.replace(/^\[|\]$/g, ""), PGPORT: parsed.port,
  PGUSER: decodeURIComponent(parsed.username), PGPASSWORD: decodeURIComponent(parsed.password),
  PGDATABASE: parsed.pathname.slice(1), PGCONNECT_TIMEOUT: "5",
  PGOPTIONS: "-c statement_timeout=10000 -c lock_timeout=8000",
};
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
function psql(sql: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"], { env });
    let output = "", errors = "";
    child.stdout.on("data", (x) => { output += String(x); });
    child.stderr.on("data", (x) => { errors += String(x); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(output.trim()) : reject(new Error(errors)));
    child.stdin.end(sql);
  });
}

test("concurrent instances claim a logical Atlas operation at most once", { timeout: 30000 }, async () => {
  const userId = randomUUID(), operationId = randomUUID();
  try {
    await psql(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      VALUES (${q(userId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${q(`${userId}@example.test`)},'',now(),'{}','{}',now(),now());`);
    const claim = `SELECT public.atlas_claim_operation(${q(userId)},${q(operationId)},'chat',repeat('a',64));`;
    const results = await Promise.all(Array.from({ length: 8 }, () => psql(claim)));
    assert.equal(results.filter((result) => result === "claimed").length, 1);
    assert.equal(results.filter((result) => result === "duplicate").length, 7);
    assert.equal(await psql(`SELECT count(*) FROM public.atlas_operations WHERE operation_id=${q(operationId)};`), "1");
    assert.equal(await psql(`SELECT public.atlas_claim_operation(${q(userId)},${q(operationId)},'chat',repeat('b',64));`), "identity_conflict");
  } finally {
    await psql(`DELETE FROM auth.users WHERE id=${q(userId)};`);
  }
});
