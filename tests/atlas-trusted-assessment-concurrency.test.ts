import assert from "node:assert/strict";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

// This suite intentionally fails, rather than skipping, without an isolated DB.
const dbUrl = process.env.ATLAS_LOCAL_DB_URL;
if (!dbUrl) throw new Error("ATLAS_LOCAL_DB_URL is required for concurrency tests");
const parsed = new URL(dbUrl);
if (!["postgres:", "postgresql:"].includes(parsed.protocol) ||
    !["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname) ||
    parsed.search !== "" || parsed.hash !== "" || !parsed.port || !parsed.username ||
    !/^\/[A-Za-z0-9_-]+$/.test(parsed.pathname)) {
  throw new Error("Concurrency tests require a direct loopback PostgreSQL URL");
}

// Each instance is a persistent PostgreSQL backend. Marker-delimited commands let
// the coordinator hold a transaction open while another backend attempts a lock.
class Session {
  private child: ChildProcessWithoutNullStreams;
  private buffer = "";
  private errors = "";
  private waiters = new Set<() => void>();
  private closed: number | null = null;
  constructor() {
    this.child = spawn("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1"], {
      // Do not inherit PGHOST, PGSERVICE, PGHOSTADDR or any other libpq
      // overrides: the validated connection string is the only target.
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        PGHOST: parsed.hostname.replace(/^\[|\]$/g, ""), PGPORT: parsed.port,
        PGUSER: decodeURIComponent(parsed.username), PGPASSWORD: decodeURIComponent(parsed.password),
        PGDATABASE: parsed.pathname.slice(1), PGCONNECT_TIMEOUT: "5",
        PGOPTIONS: "-c statement_timeout=10000 -c lock_timeout=8000" },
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
  close() { this.child.stdin.end(); this.child.kill(); }
}

const sqlQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const started = <T>(promise: Promise<T>): Promise<T> => { void promise.catch(() => {}); return promise; };
const identity = (user: string) => `SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub',${sqlQuote(user)},true);`;
const reviewSql = (f: Fixture, request = randomUUID()) => `SELECT public.atlas_review_curriculum_evidence(${sqlQuote(f.binding)},${sqlQuote(f.evidence)},${sqlQuote(f.assessment)},${sqlQuote(request)},${sqlQuote(JSON.stringify([{ criterionId: "criterion", decision: "met", supportingEvidence: "Evidence demonstrates the task.", identifiedGaps: "", recommendedCorrectivePractice: "" }]))}::jsonb,'fixture');`;
type Fixture = { reviewer: string; learner: string; branch: string; evidence: string; assessment: string; binding: string };

async function fixture(admin: Session, track: (fixture: Fixture) => void): Promise<Fixture> {
  const reviewer = randomUUID(), learner = randomUUID(), evidence = randomUUID(), assessment = randomUUID();
  const branch = `race-${randomUUID()}`;
  const f = { reviewer, learner, branch, evidence, assessment, binding: "" };
  track(f);
  await admin.query(`INSERT INTO auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) VALUES
    (${sqlQuote(reviewer)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${sqlQuote(`${reviewer}@example.test`)},'',now(),'{}','{}',now(),now()),
    (${sqlQuote(learner)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',${sqlQuote(`${learner}@example.test`)},'',now(),'{}','{}',now(),now());
    INSERT INTO atlas_review_private.reviewer_permissions(reviewer_id,branch_id,track_version,can_register,can_bind,can_review) VALUES (${sqlQuote(reviewer)},${sqlQuote(branch)},1,true,true,true);
    INSERT INTO atlas_review_private.reviewer_learners(reviewer_id,learner_id,branch_id,track_version) VALUES (${sqlQuote(reviewer)},${sqlQuote(learner)},${sqlQuote(branch)},1);
    INSERT INTO public.atlas_studyflows(user_id,branch_id,status,revision,active_roadmap) VALUES (${sqlQuote(learner)},${sqlQuote(branch)},'active',1,'{"objectives":[{"stages":[{"lessons":[{"id":"lesson","completionCriteria":"Demonstrate the task"}]}]}]}');
    INSERT INTO public.atlas_studyflow_evidence(id,user_id,branch_id,roadmap_revision,item_id,evidence_text) VALUES (${sqlQuote(evidence)},${sqlQuote(learner)},${sqlQuote(branch)},1,'lesson','Evidence demonstrates the task.');
    INSERT INTO public.atlas_studyflow_assessments(id,user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step) VALUES (${sqlQuote(assessment)},${sqlQuote(learner)},${sqlQuote(branch)},1,${sqlQuote(evidence)},'criteria_met','Good','Continue');`);
  const reviewerSession = new Session();
  try {
    const out = await reviewerSession.query(`BEGIN; ${identity(reviewer)} SELECT public.atlas_register_curriculum_version(${sqlQuote(branch)},1,'[{"moduleId":"module","criteria":[{"criterionId":"criterion","description":"Demonstrate a specific task"}],"prerequisites":[]}]'::jsonb,'fixture'); SELECT public.atlas_bind_curriculum_lesson(${sqlQuote(learner)},${sqlQuote(branch)},1,'module',1,'lesson','fixture'); COMMIT;`);
    const binding = out.split(/\r?\n/).find((line) => /^[0-9a-f-]{36}$/.test(line) && line !== reviewer);
    assert.ok(binding, "fixture binding must be returned");
    f.binding = binding;
    return f;
  } finally { reviewerSession.close(); }
}

async function waitBlocked(admin: Session, pid: string) {
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline) {
    if ((await admin.query(`SELECT coalesce((SELECT wait_event_type='Lock' FROM pg_stat_activity WHERE pid=${Number(pid)}),false);`)) === "t") return;
    await delay(40);
  }
  throw new Error(`Session ${pid} never waited on a lock`);
}
async function begin(session: Session, user?: string) {
  const out = await session.query(`BEGIN; ${user ? identity(user) : ""} SELECT pg_backend_pid();`);
  const pid = out.split(/\r?\n/).at(-1)!;
  assert.match(pid, /^\d+$/);
  return pid;
}
async function mastery(admin: Session, f: Fixture) {
  const out = await admin.query(`BEGIN; ${identity(f.learner)} SELECT mastered FROM public.atlas_curriculum_mastery_snapshot(${sqlQuote(f.branch)},1) WHERE module_id='module'; COMMIT;`);
  const result = out.split(/\r?\n/).at(-1);
  assert.match(result ?? "", /^(t|f)$/, "Expected a valid mastery record");
  return result === "t";
}

test("trusted assessment operations serialize across separate database sessions", { timeout: 120000 }, async (t) => {
  const admin = new Session();
  const fixtures: Fixture[] = [];
  async function run(name: string, body: (f: Fixture, a: Session, b: Session) => Promise<void>) {
    await t.test(name, async () => {
      const f = await fixture(admin, (item) => fixtures.push(item));
      const a = new Session(), b = new Session();
      try { await body(f, a, b); } finally { a.close(); b.close(); }
    });
  }
  try {
    await run("evidence committed before waiting review rejects stale review", async (f, a, b) => {
      await begin(a, f.learner); const pid = await begin(b, f.reviewer);
      await a.query(`SELECT public.atlas_submit_studyflow_evidence(${sqlQuote(f.branch)},'lesson','A newer submission');`);
      const review = started(b.query(reviewSql(f))); await waitBlocked(admin, pid); await a.query("COMMIT;");
      await assert.rejects(review, /Stale review target/);
      assert.equal(await mastery(admin, f), false);
    });
    await run("review committed before newer evidence cannot preserve mastery", async (f, a, b) => {
      await begin(a, f.reviewer); const pid = await begin(b, f.learner);
      await a.query(reviewSql(f)); const submit = started(b.query(`SELECT public.atlas_submit_studyflow_evidence(${sqlQuote(f.branch)},'lesson','A newer submission');`));
      await waitBlocked(admin, pid); await a.query("COMMIT;"); await submit; await b.query("COMMIT;");
      assert.equal(await mastery(admin, f), false);
    });
    await run("binding revocation before review rejects the stale review", async (f, a, b) => {
      await begin(a, f.reviewer); const pid = await begin(b, f.reviewer);
      await a.query(`SELECT public.atlas_revoke_curriculum_binding(${sqlQuote(f.binding)});`);
      const review = started(b.query(reviewSql(f))); await waitBlocked(admin, pid); await a.query("COMMIT;");
      await assert.rejects(review, /Stale review target/); assert.equal(await mastery(admin, f), false);
    });
    await run("review before binding revocation is invalidated after both commit", async (f, a, b) => {
      await begin(a, f.reviewer); const pid = await begin(b, f.reviewer);
      await a.query(reviewSql(f)); const revoke = started(b.query(`SELECT public.atlas_revoke_curriculum_binding(${sqlQuote(f.binding)});`));
      await waitBlocked(admin, pid); await a.query("COMMIT;"); await revoke; await b.query("COMMIT;");
      assert.equal(await mastery(admin, f), false);
    });
    await run("revocation prevents a blocked reviewer from reading evidence", async (f, a, b) => {
      await begin(a, f.reviewer); const pid = await begin(b, f.reviewer);
      await a.query(`SELECT public.atlas_revoke_curriculum_binding(${sqlQuote(f.binding)});`);
      const read = started(b.query(`SELECT public.atlas_reviewer_evidence(${sqlQuote(f.binding)},${sqlQuote(f.evidence)},${sqlQuote(f.assessment)});`));
      await waitBlocked(admin, pid); await a.query("COMMIT;");
      await assert.rejects(read, /Reviewer not authorized/);
      assert.equal(await mastery(admin, f), false);
    });
    await run("duplicate review requests cannot both commit", async (f, a, b) => {
      await begin(a, f.reviewer); const pid = await begin(b, f.reviewer); const request = randomUUID();
      await a.query(reviewSql(f, request)); const duplicate = started(b.query(reviewSql(f, request)));
      await waitBlocked(admin, pid); await a.query("COMMIT;"); await assert.rejects(duplicate, /duplicate key|unique constraint/i);
      const count = await admin.query(`SELECT count(*) FROM public.atlas_curriculum_reviews WHERE binding_id=${sqlQuote(f.binding)} AND trusted_review;`);
      assert.equal(count, "1"); assert.equal(await mastery(admin, f), true);
    });
    await run("a request ID cannot be replayed against another binding", async (f, a, b) => {
      const other = await fixture(admin, (item) => fixtures.push(item));
      const request = randomUUID();
      await begin(a, f.reviewer); await a.query(reviewSql(f, request)); await a.query("COMMIT;");
      await begin(b, other.reviewer);
      await assert.rejects(b.query(reviewSql(other, request)), /duplicate key|unique constraint/i);
      assert.equal(await mastery(admin, other), false);
      const count = await admin.query(`SELECT count(*) FROM public.atlas_curriculum_reviews WHERE binding_id=${sqlQuote(other.binding)} AND trusted_review;`);
      assert.equal(count, "0");
    });
    await run("concurrent reassessment invalidates mastery after commit", async (f, a, b) => {
      await begin(a, f.reviewer); await a.query(reviewSql(f)); await a.query("COMMIT;");
      await begin(a); const pid = await begin(b, f.reviewer);
      await a.query(`INSERT INTO public.atlas_studyflow_assessments(user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step) VALUES (${sqlQuote(f.learner)},${sqlQuote(f.branch)},1,${sqlQuote(f.evidence)},'needs_practice','More practice','Continue');`);
      const review = started(b.query(reviewSql(f))); await waitBlocked(admin, pid); await a.query("COMMIT;"); await assert.rejects(review, /Stale review target/);
      assert.equal(await mastery(admin, f), false);
    });
    await run("snapshot during reassessment cannot outlive its committed assessment", async (f, a, b) => {
      await begin(a, f.reviewer); await a.query(reviewSql(f)); await a.query("COMMIT;");
      await begin(a); await begin(b, f.learner);
      await a.query(`INSERT INTO public.atlas_studyflow_assessments(user_id,branch_id,roadmap_revision,evidence_id,decision,feedback,next_step) VALUES (${sqlQuote(f.learner)},${sqlQuote(f.branch)},1,${sqlQuote(f.evidence)},'needs_practice','More practice','Continue');`);
      // READ COMMITTED may legitimately return the previously committed review
      // while the new assessment is uncommitted. A fresh read must invalidate it.
      const beforeCommit = await b.query(`SELECT mastered FROM public.atlas_curriculum_mastery_snapshot(${sqlQuote(f.branch)},1) WHERE module_id='module';`);
      assert.equal(beforeCommit, "t");
      await a.query("COMMIT;"); await b.query("COMMIT;");
      assert.equal(await mastery(admin, f), false);
    });
    await run("permission revoked before review denies the waiting review", async (f, a, b) => {
      await begin(a); const pid = await begin(b, f.reviewer);
      await a.query(`UPDATE atlas_review_private.reviewer_permissions SET revoked_at=now() WHERE reviewer_id=${sqlQuote(f.reviewer)} AND branch_id=${sqlQuote(f.branch)};`);
      const review = started(b.query(reviewSql(f))); await waitBlocked(admin, pid); await a.query("COMMIT;");
      await assert.rejects(review, /Reviewer not authorized/); assert.equal(await mastery(admin, f), false);
    });
    await run("authorized review linearized before permission revocation remains historical", async (f, a, b) => {
      await begin(a, f.reviewer); const pid = await begin(b);
      await a.query(reviewSql(f)); const revoke = started(b.query(`UPDATE atlas_review_private.reviewer_permissions SET revoked_at=now() WHERE reviewer_id=${sqlQuote(f.reviewer)} AND branch_id=${sqlQuote(f.branch)};`));
      await waitBlocked(admin, pid); await a.query("COMMIT;"); await revoke; await b.query("COMMIT;");
      assert.equal(await mastery(admin, f), true);
    });
    assert.equal(await admin.query("SELECT has_table_privilege('service_role','public.atlas_studyflow_evidence','UPDATE') OR has_table_privilege('service_role','public.atlas_studyflow_assessments','DELETE');"), "f");
  } finally {
    for (const f of fixtures) {
      await admin.query(`DELETE FROM public.atlas_curriculum_reviews WHERE user_id=${sqlQuote(f.learner)};
        DELETE FROM atlas_review_private.binding_audit WHERE binding_id IN (SELECT id FROM public.atlas_curriculum_bindings WHERE user_id=${sqlQuote(f.learner)});
        DELETE FROM public.atlas_curriculum_bindings WHERE user_id=${sqlQuote(f.learner)};
        DELETE FROM atlas_review_private.version_registrations WHERE branch_id=${sqlQuote(f.branch)};
        DELETE FROM public.atlas_curriculum_modules WHERE branch_id=${sqlQuote(f.branch)};
        DELETE FROM atlas_review_private.reviewer_learners WHERE branch_id=${sqlQuote(f.branch)};
        DELETE FROM atlas_review_private.reviewer_permissions WHERE branch_id=${sqlQuote(f.branch)};
        DELETE FROM auth.users WHERE id IN (${sqlQuote(f.reviewer)},${sqlQuote(f.learner)});`);
    }
    admin.close();
  }
});
