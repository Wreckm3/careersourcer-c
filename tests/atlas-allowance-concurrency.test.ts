import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const dbUrl = process.env.ATLAS_LOCAL_DB_URL;
if (!dbUrl) throw new Error("ATLAS_LOCAL_DB_URL is required for allowance concurrency tests");
const parsed = new URL(dbUrl);
if (!["postgres:", "postgresql:"].includes(parsed.protocol) ||
    !["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) ||
    parsed.search !== "" || parsed.hash !== "" || !parsed.port || !parsed.username ||
    !/^\/[A-Za-z0-9_-]+$/.test(parsed.pathname)) {
  throw new Error("Allowance concurrency tests require a direct loopback PostgreSQL URL");
}

class Session {
  private child: ChildProcessWithoutNullStreams;
  private buffer = "";
  private errors = "";
  private waiters = new Set<() => void>();
  private closed: number | null = null;

  constructor() {
    this.child = spawn("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"], {
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        PGHOST: parsed.hostname.replace(/^\[|\]$/g, ""),
        PGPORT: parsed.port,
        PGUSER: decodeURIComponent(parsed.username),
        PGPASSWORD: decodeURIComponent(parsed.password),
        PGDATABASE: parsed.pathname.slice(1),
        PGCONNECT_TIMEOUT: "5",
        PGOPTIONS: "-c statement_timeout=10000 -c lock_timeout=8000",
      },
      stdio: "pipe",
    });
    this.child.stdout.setEncoding("utf8");
    this.child.stderr.setEncoding("utf8");
    this.child.stdout.on("data", (chunk: string) => { this.buffer += chunk; this.notify(); });
    this.child.stderr.on("data", (chunk: string) => { this.errors += chunk; this.notify(); });
    this.child.on("error", (error) => { this.errors += error.message; this.closed = -1; this.notify(); });
    this.child.on("close", (code) => { this.closed = code ?? -1; this.notify(); });
  }

  private notify() { for (const waiter of this.waiters) waiter(); }

  async query(sql: string): Promise<string> {
    const marker = `end_${randomUUID().replaceAll("-", "")}`;
    this.child.stdin.write(`${sql}\n\\echo ${marker}\n`);
    const deadline = Date.now() + 15000;
    while (true) {
      const match = new RegExp(`${marker}\\r?\\n`).exec(this.buffer);
      if (match) {
        const result = this.buffer.slice(0, match.index).trim();
        this.buffer = this.buffer.slice(match.index + match[0].length);
        return result;
      }
      if (this.closed !== null) throw new Error(`psql failed: ${this.errors.trim()}`);
      if (Date.now() >= deadline) throw new Error("Timed out waiting for PostgreSQL session");
      await new Promise<void>((resolve) => {
        const wake = () => { this.waiters.delete(wake); clearTimeout(timer); resolve(); };
        const timer = setTimeout(wake, 100);
        this.waiters.add(wake);
      });
    }
  }

  close(): Promise<void> {
    if (this.closed !== null) return Promise.resolve();
    return new Promise((resolve) => {
      this.child.once("close", () => resolve());
      this.child.stdin.end();
      this.child.kill();
    });
  }
}

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const started = <T>(promise: Promise<T>): Promise<T> => { void promise.catch(() => {}); return promise; };

async function begin(session: Session, userId: string): Promise<string> {
  const output = await session.query(`BEGIN;
    SET LOCAL ROLE authenticated;
    SELECT set_config('request.jwt.claim.sub',${quote(userId)},true);
    SELECT pg_backend_pid();`);
  const pid = output.split(/\r?\n/).at(-1);
  assert.match(pid ?? "", /^\d+$/);
  return pid!;
}

async function waitBlocked(admin: Session, pid: string) {
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline) {
    if ((await admin.query(`SELECT coalesce((SELECT wait_event_type='Lock' FROM pg_stat_activity WHERE pid=${Number(pid)}),false);`)) === "t") return;
    await delay(40);
  }
  throw new Error(`Session ${pid} never waited on the wallet lock`);
}

test("concurrent Founder allowance requests create one configured grant", { timeout: 120000 }, async () => {
  const admin = new Session();
  const first = new Session();
  const second = new Session();
  const userId = randomUUID();

  try {
    await admin.query(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      VALUES (${quote(userId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${userId}@example.test`)},'',now(),'{}','{}',now(),now());
      INSERT INTO public.founder_atlas_entitlements(user_id,granted_at) VALUES (${quote(userId)},now()-interval '2 months');`);

    await begin(first, userId);
    await first.query("SELECT public.ensure_atlas_allowance();");

    const secondPid = await begin(second, userId);
    const concurrentRequest = started(second.query("SELECT public.ensure_atlas_allowance();"));
    await waitBlocked(admin, secondPid);

    await first.query("COMMIT;");
    await concurrentRequest;
    await second.query("COMMIT;");

    const configuredCredits = await admin.query("SELECT monthly_credits FROM public.atlas_allowance_config WHERE tier='elite' AND active;");
    const availableCredits = await admin.query(`SELECT flexible_balance+reserve_balance+promotional_balance+purchased_balance
      FROM public.atlas_credit_wallets WHERE user_id=${quote(userId)};`);
    const grants = await admin.query(`SELECT count(*) FROM public.atlas_allowance_grants
      WHERE user_id=${quote(userId)} AND tier='elite' AND grant_type='subscription';`);
    assert.equal(availableCredits, configuredCredits);
    assert.equal(grants, "1");
  } finally {
    await Promise.all([first.close(), second.close()]);
    await admin.query(`DELETE FROM auth.users WHERE id=${quote(userId)};`);
    await admin.close();
  }
});

test("concurrent beta allowance provisioning creates one bounded grant", { timeout: 120000 }, async () => {
  const admin = new Session();
  const first = new Session();
  const second = new Session();
  const operatorId = randomUUID();
  const userId = randomUUID();

  try {
    await admin.query(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      VALUES
        (${quote(operatorId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${operatorId}@example.test`)},'',now(),'{}','{}',now(),now()),
        (${quote(userId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${userId}@example.test`)},'',now(),'{}','{}',now(),now());
      INSERT INTO public.founder_atlas_entitlements(user_id) VALUES (${quote(operatorId)});
      INSERT INTO public.atlas_founder_operators(user_id) VALUES (${quote(operatorId)});
      BEGIN;
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub',${quote(operatorId)},true);
      SELECT public.atlas_beta_access_grant(${quote(userId)}::uuid,80);
      COMMIT;`);

    await begin(first, userId);
    await first.query("SELECT public.ensure_atlas_allowance();");

    const secondPid = await begin(second, userId);
    const concurrentRequest = started(second.query("SELECT public.ensure_atlas_allowance();"));
    await waitBlocked(admin, secondPid);

    await first.query("COMMIT;");
    await concurrentRequest;
    await second.query("COMMIT;");

    const availableCredits = await admin.query(`SELECT flexible_balance+reserve_balance+promotional_balance+purchased_balance
      FROM public.atlas_credit_wallets WHERE user_id=${quote(userId)};`);
    const grants = await admin.query(`SELECT count(*) FROM public.atlas_allowance_grants
      WHERE user_id=${quote(userId)} AND tier='elite' AND grant_type='subscription';`);
    assert.equal(availableCredits, "80");
    assert.equal(grants, "1");
  } finally {
    await Promise.all([first.close(), second.close()]);
    await admin.query(`DELETE FROM public.atlas_beta_access WHERE user_id=${quote(userId)};`);
    await admin.query(`DELETE FROM auth.users WHERE id IN (${quote(operatorId)},${quote(userId)});`);
    await admin.close();
  }
});
