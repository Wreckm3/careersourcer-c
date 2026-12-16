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

test("global monthly cap serializes reservations across accounts before wallet mutation", { timeout: 120000 }, async () => {
  const admin = new Session();
  const first = new Session();
  const second = new Session();
  const firstUserId = randomUUID();
  const secondUserId = randomUUID();
  let controlsBefore: string | null = null;

  try {
    controlsBefore = await admin.query("SELECT row_to_json(controls)::text FROM public.atlas_financial_controls controls WHERE id=1;");
    assert.ok(controlsBefore, "financial controls must exist");
    await admin.query(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      VALUES
        (${quote(firstUserId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${firstUserId}@example.test`)},'',now(),'{}','{}',now(),now()),
        (${quote(secondUserId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${secondUserId}@example.test`)},'',now(),'{}','{}',now(),now());
      SELECT public.atlas_grant_allowance(${quote(firstUserId)},'builder','monthly-cap-first',now()+interval '30 days','subscription');
      SELECT public.atlas_grant_allowance(${quote(secondUserId)},'builder','monthly-cap-second',now()+interval '30 days','subscription');
      UPDATE public.atlas_financial_controls
      SET emergency_shutdown=false, individual_daily_budget_micro_kes=1000000000,
          global_daily_budget_micro_kes=2500000000, global_monthly_budget_micro_kes=10
      WHERE id=1;`);

    await first.query("BEGIN;");
    const firstReservation = JSON.parse(await first.query(`SELECT public.atlas_reserve_request(${quote(firstUserId)},'monthly-cap-first','fixture',1,6);`)) as { reserved?: boolean };
    assert.equal(firstReservation.reserved, true, "first account reserves within the monthly ceiling");

    const secondPid = await second.query("BEGIN; SELECT pg_backend_pid();");
    const competingReservation = started(second.query(`SELECT public.atlas_reserve_request(${quote(secondUserId)},'monthly-cap-second','fixture',1,6);`));
    await waitBlocked(admin, secondPid);
    await first.query("COMMIT;");
    const outcome = JSON.parse(await competingReservation) as { reserved?: boolean; reason?: string; budget_window?: string };
    assert.deepEqual(outcome, { reserved: false, reason: "spending_limit", budget_window: "monthly" }, "second account sees the committed monthly reservation after the shared control lock releases");
    await second.query("COMMIT;");

    assert.equal(await admin.query(`SELECT flexible_balance FROM public.atlas_credit_wallets WHERE user_id=${quote(firstUserId)};`), "239");
    assert.equal(await admin.query(`SELECT flexible_balance FROM public.atlas_credit_wallets WHERE user_id=${quote(secondUserId)};`), "240");
    assert.equal(await admin.query(`SELECT count(*) FROM public.atlas_usage_requests WHERE user_id=${quote(secondUserId)} AND request_id='monthly-cap-second';`), "0");
  } finally {
    await Promise.all([first.close(), second.close()]);
    if (controlsBefore) await admin.query(`UPDATE public.atlas_financial_controls AS controls SET
      (emergency_shutdown,individual_daily_budget_micro_kes,global_daily_budget_micro_kes,global_monthly_budget_micro_kes) =
      (SELECT emergency_shutdown,individual_daily_budget_micro_kes,global_daily_budget_micro_kes,global_monthly_budget_micro_kes
       FROM pg_catalog.jsonb_populate_record(NULL::public.atlas_financial_controls,${quote(controlsBefore)}::jsonb)) WHERE controls.id=1;`);
    await admin.query(`DELETE FROM auth.users WHERE id IN (${quote(firstUserId)},${quote(secondUserId)});`);
    await admin.close();
  }
});

test("concurrent Groq reservations serialize the shared quota and reject duplicate IDs", { timeout: 120000 }, async () => {
  const admin = new Session();
  const first = new Session();
  const second = new Session();
  const userId = randomUUID();
  const requestId = randomUUID();
  const reserve = (id: string) => `SELECT public.atlas_reserve_groq_request(${quote(userId)},${quote(id)},1,100,200,'free');`;
  try {
    await admin.query(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
      VALUES (${quote(userId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${userId}@example.test`)},'',now(),'{}','{}',now(),now());
      INSERT INTO public.founder_atlas_entitlements(user_id) VALUES (${quote(userId)});
      SELECT public.atlas_grant_allowance(${quote(userId)},'builder',${quote(requestId)},now()+interval '30 days','subscription');
      INSERT INTO eligibility_private.age_declarations(user_id,status) VALUES (${quote(userId)},'adult');
      INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
      VALUES (${quote(userId)},'adult_18_plus','approved',now(),now()+interval '1 day','groq-test-002');
      INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
      VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1024,now()+interval '1 day','synthetic concurrency fixture');
      SELECT public.atlas_claim_operation(${quote(userId)},${quote(requestId)},'chat',repeat('a',64));
      UPDATE public.atlas_groq_limit_config SET enabled=true, compliance_enabled=true,
        provider_terms_reviewed_at=now(),provider_terms_evidence_ref='terms-test-002',
        retention_reviewed_at=now(),retention_evidence_ref='retention-test-002',
        verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='adult-test-002',
        requests_per_minute=1 WHERE id=1;`);
    await first.query("BEGIN;");
    assert.equal(JSON.parse(await first.query(reserve(requestId))).reserved, true);
    const pid = await second.query("BEGIN; SELECT pg_backend_pid();");
    const concurrent = started(second.query(reserve(randomUUID())));
    await waitBlocked(admin, pid);
    await first.query("COMMIT;");
    assert.equal(JSON.parse(await concurrent).reason, "rate_limited");
    await second.query("COMMIT;");
    const duplicate = JSON.parse(await admin.query(reserve(requestId)));
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.reserved, false);
    assert.equal(await admin.query(`SELECT count(*) FROM public.atlas_groq_rate_reservations r JOIN public.atlas_usage_requests u ON u.id=r.request_uuid WHERE u.user_id=${quote(userId)};`), "1");

    // Two independent Edge instances contend for the same committed request.
    // The second transaction must wait, then see the durable held latch.
    const requestUuid = await admin.query(`SELECT id FROM public.atlas_usage_requests WHERE user_id=${quote(userId)} AND request_id=${quote(requestId)};`);
    await first.query("BEGIN;");
    const lease = await first.query(`SELECT public.atlas_groq_begin_dispatch(${quote(requestUuid)});`);
    assert.match(lease, /^[0-9a-f-]{36}$/i);
    const dispatchPid = await second.query("BEGIN; SELECT pg_backend_pid();");
    const competingDispatch = started(second.query(`SELECT public.atlas_groq_begin_dispatch(${quote(requestUuid)});`));
    await waitBlocked(admin, dispatchPid);
    await first.query("COMMIT;");
    assert.equal(await competingDispatch, "");
    await second.query("COMMIT;");

    // Simulate a process losing a cooldown-write transaction. Its rollback
    // must leave the original latch held across database connections.
    await first.query("BEGIN;");
    assert.equal(await first.query(`SELECT public.atlas_groq_finish_dispatch(${quote(requestUuid)},${quote(lease)},30);`), "t");
    await first.query("ROLLBACK;");
    assert.equal(await second.query(`SELECT public.atlas_groq_begin_dispatch(${quote(requestUuid)});`), "");
    assert.equal(await admin.query(`SELECT public.atlas_groq_finish_dispatch(${quote(requestUuid)},${quote(lease)},30);`), "t");
    assert.equal(await admin.query(`SELECT public.atlas_groq_begin_dispatch(${quote(requestUuid)});`), "");
  } finally {
    await Promise.all([first.close(), second.close()]);
    await admin.query(`UPDATE public.atlas_groq_dispatch_latch SET request_uuid=NULL,lease=NULL,acquired_at=NULL WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests WHERE user_id=${quote(userId)});
      DELETE FROM public.atlas_groq_dispatch_attempts WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests WHERE user_id=${quote(userId)});
      DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests WHERE user_id=${quote(userId)});
      DELETE FROM eligibility_private.account_reviews WHERE user_id=${quote(userId)};
      DELETE FROM auth.users WHERE id=${quote(userId)};
      DELETE FROM public.atlas_verified_metering_rates WHERE model='openai/gpt-oss-120b';
      UPDATE public.atlas_groq_limit_config SET enabled=false, requests_per_minute=28, cooldown_until=NULL WHERE id=1;`);
    await admin.close();
  }
});

test("five eligible learners share the global quota and one dispatch latch", { timeout: 120000 }, async () => {
  const admin = new Session();
  const sessions = Array.from({ length: 5 }, () => new Session());
  const users = Array.from({ length: 5 }, () => ({ userId: randomUUID(), requestId: randomUUID() }));
  const ids = users.map(({ userId }) => quote(userId)).join(",");
  let configBefore: string | null = null;
  let controlsBefore: string | null = null;
  try {
    configBefore = await admin.query("SELECT row_to_json(cfg)::text FROM public.atlas_groq_limit_config cfg WHERE id=1;");
    controlsBefore = await admin.query("SELECT row_to_json(controls)::text FROM public.atlas_financial_controls controls WHERE id=1;");
    assert.ok(configBefore && controlsBefore, "test control rows must exist");
    const rows = users.map(({ userId }) => `(${quote(userId)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${quote(`${userId}@example.test`)},'',now(),'{}','{}',now(),now())`).join(",");
    const setup = users.map(({ userId, requestId }) => `
      INSERT INTO public.founder_atlas_entitlements(user_id) VALUES (${quote(userId)});
      SELECT public.atlas_grant_allowance(${quote(userId)},'builder',${quote(requestId)},now()+interval '30 days','subscription');
      INSERT INTO eligibility_private.age_declarations(user_id,status) VALUES (${quote(userId)},'adult');
      INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
        VALUES (${quote(userId)},'adult_18_plus','approved',now(),now()+interval '1 day','synthetic-five-learner-test');
      SELECT public.atlas_claim_operation(${quote(userId)},${quote(requestId)},'chat',repeat('a',64));`).join("\n");
    await admin.query(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) VALUES ${rows};
      ${setup}
      INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
        VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,1300,now()+interval '1 day','synthetic five learner test');
      UPDATE public.atlas_groq_limit_config SET enabled=true,compliance_enabled=true,cooldown_until=NULL,
        requests_per_minute=28,requests_per_day=950,tokens_per_minute=7500,tokens_per_day=190000,
        account_requests_per_minute=4,account_requests_per_day=200,account_tokens_per_minute=4000,account_tokens_per_day=30000,
        provider_terms_reviewed_at=now(),provider_terms_evidence_ref='synthetic-terms',
        retention_reviewed_at=now(),retention_evidence_ref='synthetic-retention',
        verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='synthetic-adult' WHERE id=1;
      UPDATE public.atlas_financial_controls SET emergency_shutdown=false,
        individual_daily_budget_micro_kes=1000000000,global_daily_budget_micro_kes=2500000000,
        global_monthly_budget_micro_kes=2500000000 WHERE id=1;`);

    const reserve = ({ userId, requestId }: typeof users[number]) =>
      `SELECT public.atlas_reserve_groq_request(${quote(userId)},${quote(requestId)},1,700,1300,'free');`;
    // Hold the singleton quota row while four independent database sessions
    // attempt reservations. The four calls commit separately after it opens.
    await sessions[0].query("BEGIN;");
    const first = JSON.parse(await sessions[0].query(reserve(users[0]))) as { reserved?: boolean; reason?: string };
    const pids: string[] = [];
    for (const session of sessions.slice(1)) pids.push(await session.query("BEGIN; SELECT pg_backend_pid();"));
    const pending = sessions.slice(1).map((session, i) => started(session.query(`${reserve(users[i+1])} COMMIT;`)));
    for (const pid of pids) await waitBlocked(admin, pid);
    await sessions[0].query("COMMIT;");
    const outcomes = [first, ...(await Promise.all(pending)).map((result) => JSON.parse(result) as { reserved?: boolean; reason?: string })];
    assert.equal(outcomes.filter((result) => result.reserved === true).length, 3, "at most 6000 of 7500 reserved tokens are admitted");
    assert.equal(outcomes.filter((result) => result.reason === "rate_limited").length, 2, "other learners receive rate-limited status");
    assert.equal(await admin.query(`SELECT COALESCE(sum(r.reserved_tokens),0) FROM public.atlas_groq_rate_reservations r JOIN public.atlas_usage_requests u ON u.id=r.request_uuid WHERE u.user_id IN (${ids});`), "6000");

    const admitted = JSON.parse(await admin.query(`SELECT json_agg(id ORDER BY id)::text FROM public.atlas_usage_requests WHERE user_id IN (${ids}) AND status='reserved';`)) as string[];
    assert.equal(admitted.length, 3);
    const leases = await Promise.all(admitted.map((requestUuid, i) => sessions[i].query(`SELECT public.atlas_groq_begin_dispatch(${quote(requestUuid)});`)));
    assert.equal(leases.filter((lease) => /^[0-9a-f-]{36}$/i.test(lease)).length, 1, "the provider dispatch latch is single-flight across learners");
  } finally {
    await Promise.all(sessions.map((session) => session.close()));
    await admin.query(`UPDATE public.atlas_groq_dispatch_latch SET request_uuid=NULL,lease=NULL,acquired_at=NULL WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests WHERE user_id IN (${ids}));
      DELETE FROM public.atlas_groq_dispatch_attempts WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests WHERE user_id IN (${ids}));
      DELETE FROM public.atlas_groq_rate_reservations WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests WHERE user_id IN (${ids}));
      DELETE FROM eligibility_private.account_reviews WHERE user_id IN (${ids});
      DELETE FROM auth.users WHERE id IN (${ids});
      DELETE FROM public.atlas_verified_metering_rates WHERE model='openai/gpt-oss-120b' AND source='synthetic five learner test';`);
    if (configBefore) await admin.query(`UPDATE public.atlas_groq_limit_config AS cfg SET
      (enabled,compliance_enabled,cooldown_until,requests_per_minute,requests_per_day,tokens_per_minute,tokens_per_day,
       account_requests_per_minute,account_requests_per_day,account_tokens_per_minute,account_tokens_per_day,
       provider_terms_reviewed_at,provider_terms_evidence_ref,retention_reviewed_at,retention_evidence_ref,
       verified_adult_policy_reviewed_at,verified_adult_policy_evidence_ref) =
      (SELECT enabled,compliance_enabled,cooldown_until,requests_per_minute,requests_per_day,tokens_per_minute,tokens_per_day,
       account_requests_per_minute,account_requests_per_day,account_tokens_per_minute,account_tokens_per_day,
       provider_terms_reviewed_at,provider_terms_evidence_ref,retention_reviewed_at,retention_evidence_ref,
       verified_adult_policy_reviewed_at,verified_adult_policy_evidence_ref
       FROM pg_catalog.jsonb_populate_record(NULL::public.atlas_groq_limit_config,${quote(configBefore)}::jsonb)) WHERE cfg.id=1;`);
    if (controlsBefore) await admin.query(`UPDATE public.atlas_financial_controls AS controls SET
      (emergency_shutdown,individual_daily_budget_micro_kes,global_daily_budget_micro_kes,global_monthly_budget_micro_kes) =
      (SELECT emergency_shutdown,individual_daily_budget_micro_kes,global_daily_budget_micro_kes,global_monthly_budget_micro_kes
       FROM pg_catalog.jsonb_populate_record(NULL::public.atlas_financial_controls,${quote(controlsBefore)}::jsonb)) WHERE controls.id=1;`);
    await admin.close();
  }
});
