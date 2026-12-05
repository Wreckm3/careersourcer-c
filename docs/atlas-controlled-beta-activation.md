# Atlas controlled beta activation

This is a release checklist, not activation approval. Keep the global emergency
shutdown enabled and the Groq provider gate disabled until the Founder explicitly
authorizes activation. Never create synthetic approvals in a production database.

## Automated engineering checks

1. Run the final commit's isolated database workflow. Require successful
   migrations, database lint, pgTAP, financial and concurrency tests, mocked
   provider and handler tests, TypeScript, ESLint and the production build.
2. In an isolated environment use synthetic learner data and mocked provider
   responses to check 429s, persistence failure, process interruption, retries,
   duplicate IDs, eligibility denial, settlement and operator reconciliation.
   A live provider smoke test has cost and privacy implications and requires
   separate explicit approval and an eligible adult operator.
3. Validate the actual serialized GPT-OSS prompt, strict StudyFlow schema and
   completion reservation against the account's verified rolling quotas. The
   completion allowance includes reasoning tokens. Do not omit system safety,
   curriculum instructions, relevant context or the latest user message to
   force a request through. On 6 December 2026 the Founder reported checking
   Show Current Project Limits for `openai/gpt-oss-120b` on the Free plan:
   30 requests/minute, 1,000 requests/day, 8,000 tokens/minute and 200,000
   tokens/day. The earlier 2,000 TPM provider-limit report was incorrect.
   Recheck the dashboard before activation, as account limits can change.

   Prepare conservative shared limits of 28 requests/minute, 950 requests/day,
   7,500 tokens/minute and 190,000 tokens/day. The migration preserves any
   lower limits already configured by an operator, so verify the effective
   values after an authorized deployment. The reviewed independent per-learner
   defaults are 4 requests/minute, 200 requests/day, 4,000 tokens/minute
   and 30,000 tokens/day. These are Atlas fairness controls, not Groq limits.
   Both sets of rolling limits apply, so the per-learner cap can still reject
   a request that fits the provider and shared Atlas budgets. The migration
   does not increase an existing learner TPM setting: an existing 2,000 cap
   stays at 2,000 until an operator explicitly applies a reviewed increase.
   The migration only lowers the existing daily cap to at most 30,000 and
   retains any stricter override. The quota-preflight uses the stricter configured per-request input
   ceiling after reserving maximum completion tokens. The atomic reservation
   separately accounts for other requests already in the rolling windows.

   After a separate deployment authorization, a privileged operator may review
   the actual singleton values and change the TPM only if the current value is
   the value expressly approved for increase. For example, **only if the
   existing 2,000 limit has been reviewed and the 4,000 increase approved**:

   ```sql
   UPDATE public.atlas_groq_limit_config
   SET account_tokens_per_minute = 4000
   WHERE id = 1 AND enabled = false
     AND account_tokens_per_minute = 2000
     AND account_tokens_per_day = 30000
     AND EXISTS (SELECT 1 FROM public.atlas_financial_controls
                 WHERE id = 1 AND emergency_shutdown = true)
   RETURNING account_tokens_per_minute;
   ```

   A zero-row result means a value or control differs from this example; stop
   and review rather than overwriting it. If the daily cap is deliberately
   lower, use that reviewed value in the comparison and retain it. Record the approval
   through the organization's change-control process. This SQL does not enable
   Groq, alter emergency shutdown, or replace the independent financial and
   eligibility checks. Do not execute it during preparation.

   Admission is not a quality guarantee. With the current 700-token completion
   cap, a compact schema-valid synthetic roadmap used 186 visible tokens, but
   a more detailed valid example used 1,231 before reasoning. Actual reasoning
   consumption is unknown until observed, and is included in the same output
   cap. Review completion limits and representative quality before enabling
   beta StudyFlow; increasing output also reduces the input budget under TPM.

## Manual verification and approval

1. Verify model availability, actual project and account quotas, billing plan,
   and input, cached-input and output prices directly with Groq. Verify the
   applicable USD/KES conversion and any FX spread, tax or fees. The model
   page and older indexed prices have disagreed; do not reuse a stale quote.
2. An authorized operator should enter a time-limited, evidence-backed row in
   `atlas_verified_metering_rates`: rates are **micro-KES per million tokens**,
   model is `openai/gpt-oss-120b`, and `input_token_ceiling` must fit both the
   verified financial cap and the account quota after maximum output. Round
   costs conservatively. Verify the stored source and expiry independently.
   Never use free-tier status as a zero rate or invent an evidence reference.
3. Complete genuine review of provider terms, data retention settings and the
   adult-only policy. Record actual review timestamps and restricted evidence
   through the authorized `atlas_groq_set_compliance` flow. Independently
   review each tester as an eligible adult; a declared birth date or Founder,
   paid or beta entitlement is not independent age verification.
4. Confirm individual and global spending caps, credit allowances and
   reconciliation ownership. Grant complimentary beta access only through the
   existing Founder-controlled mechanism and verify expiry and revocation.
   Confirm operators can monitor unsettled reservations, model usage, provider
   errors, cooldowns and circuit state, with a named response owner.
   Testers can recover an operation ID and accounting status from another
   signed-in device. A status lookup does not resend a request or retrieve a
   lost answer; an uncertain request needs reconciliation before any deliberate
   new attempt. Do not claim exactly-once provider execution.

## Deployment and activation after authorization

1. Have the Founder approve the final commit and release scope. Deploy the
   reviewed migrations first, then the matching Edge Function and client using
   the established authorized deployment workflow. Confirm provider gate and
   emergency shutdown remain closed while checking the deployment.
2. Verify the server-only provider secrets and exact model identifier without
   printing them. Verify the pricing row, configured global and account request
   and token quotas, spending limits, compliance records, adult reviews and
   beta entitlements. Never infer approval from a secret being configured.
3. After a separate explicit go-live decision, the authorized operator may
   enable the Groq gate and release emergency shutdown through approved controls.
   Observe one explicitly approved synthetic adult smoke test; investigate any
   uncertain result before permitting another dispatch. Closely monitor costs,
   failures and the safety gates throughout the controlled beta.

## Pause and rollback

Enable emergency shutdown and disable the Groq provider gate if unexpected
usage, eligibility, retention, financial or provider behavior occurs. A
database control cannot recall an upstream HTTP call already in flight. Keep
all reservation, response-ID and audit records for evidence-backed
reconciliation. If an approved rollback to OpenAI is needed, restore the
previous reviewed function and provider configuration, subject to its own
eligibility and pricing checks; do not silently switch to another model.

The Groq dispatch latch does not expire automatically. If held after a crash or
uncertain provider outcome, close both controls, stop all old Edge workers and
in-flight requests, wait beyond their maximum lifetime, and revoke or rotate the
Groq credential before recovery: a stale worker already holding credentials
cannot be fenced by a database transaction alone. Investigate provider records
and reconcile the held reservation using evidence. Only then may an authorized
Founder use `atlas_groq_recover_dispatch` with a genuine evidence reference;
the database requires a latch older than five minutes and both controls closed
and records the recovery. Do not assume exactly-once external execution.
