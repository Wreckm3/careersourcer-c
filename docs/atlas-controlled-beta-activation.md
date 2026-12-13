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
   values after an authorized deployment. The independent per-learner limits
   are 4 requests/minute, 200 requests/day,
   30,000 tokens/day, and a proposed TPM ceiling of 5,500. These are Atlas
   fairness controls, not Groq limits. Both shared and per-learner rolling
   limits apply. The new migration changes only the column default to 5,500;
   it does not change the existing singleton value, which remains 2,000 on the
   current migration chain. The migration that established 4,000 as the
   previous default also retained any existing TPM setting. The existing daily
   cap is lowered to at most 30,000 while retaining any stricter override.
   Preflight reserves the operation's full completion allowance, including
   reasoning tokens, before calculating the allowed input bound. The atomic
   reservation separately accounts for requests already in the rolling
   windows.

   After a separate deployment authorization and explicit approval of the
   5,500 proposal, a privileged operator may review the singleton values and
   apply the TPM change only if the current value is exactly the reviewed
   2,000 value. This compare-and-set intentionally touches no request limit,
   daily token limit, shared quota, spending limit, compliance state, or
   emergency control:

   ```sql
   UPDATE public.atlas_groq_limit_config
   SET account_tokens_per_minute = 5500
   WHERE id = 1 AND enabled = false
     AND account_tokens_per_minute = 2000
     AND account_tokens_per_day = 30000
     AND EXISTS (SELECT 1 FROM public.atlas_financial_controls
                 WHERE id = 1 AND emergency_shutdown = true)
   RETURNING account_tokens_per_minute;
   ```

   A zero-row result means a value or control differs from this example; stop
   and review rather than overwriting it. If any operator-set TPM is lower
   than 5,500 or the daily cap is lower than 30,000, retain that restriction
   unless separately reviewed and approved. Record the decision through
   change control. This SQL does not enable Groq, alter emergency shutdown,
   or replace financial and eligibility checks. Do not execute it during
   preparation.

   Server-owned completion allowances are 700 tokens for ordinary conversation,
   1,000 for curriculum guidance, 1,000 for StudyFlow assessments, and 2,000
   for roadmap generation and revision. Reasoning is included, not added on
   top. Synthetic fixtures fit under the 5,500 TPM proposal: the largest
   mature-context sample reserves 5,128 tokens (3,128 input and 2,000
   completion). A compact schema-valid synthetic roadmap used 186 visible
   tokens, while an intentionally detailed valid fixture used 7,499. These
   checks establish quota fit and schema behavior only, not model quality or
   likely output length. Larger completion allowances reduce available input
   budget under both shared and per-learner TPM.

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
   Before enabling the gate, inspect the maximum reservation with the actual
   verified rates and proposed roadmap budget:

   ```sql
   SELECT model, input_token_ceiling, input_rate, cached_rate, output_rate,
          ceil((input_rate::numeric * input_token_ceiling
              + output_rate::numeric * 2000) / 1000000)::bigint
            AS roadmap_reservation_micro_kes,
          verified_until, source
   FROM public.atlas_verified_metering_rates
   WHERE model = 'openai/gpt-oss-120b'
     AND verified_until > now();
   ```

   If Atlas reports that credits or verified pricing are unavailable, inspect
   the sanitized `Atlas request reservation failed` Edge Function log. Its
   `reason`, `provider`, and `model` identify the failed guard; `code` is set
   only for an RPC error. `pricing_unavailable` means the exact model has no
   currently verified rate row; `budget_unavailable` means its current wallet
   grant/configuration is inconsistent; `rpc_error` requires checking the
   reported PostgREST/PostgreSQL code and whether the matching migrations are
   deployed. Do not repair these by changing a balance, inserting unverified
   pricing, or bypassing the reservation function.

   Compare this maximum reservation and the planned five-call total against
   the currently configured individual and global daily spend headroom. Do
   not raise either cap to make the test pass.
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
2. Verify server-only Supabase Function secrets without printing their values:
   `ATLAS_PROVIDER=groq`, `ATLAS_MODEL=openai/gpt-oss-120b`, and
   `GROQ_API_KEY`. Set them only in the approved secret manager, never in the
   browser, repository, or build logs. Verify the pricing row, configured
   quotas, spending headroom, compliance records, independent adult review,
   and beta entitlement. A configured secret is not approval.
3. After genuine terms, retention, privacy, and adult-policy reviews, a
   Founder operator records only real opaque evidence references using the
   authenticated `atlas_groq_set_compliance(true, terms_ref, retention_ref,
   adult_policy_ref)` RPC. This records the actual review timestamp but does
   not enable generation. Do not run this during preparation or use placeholder
   evidence.
4. With the Groq gate still disabled and emergency shutdown still active, a
   privileged operator reviews the row and uses the compare-and-set above only
   if the exact existing TPM value and separate approval match. Recheck all
   configured request, token, and financial limits after the change.
5. Once pricing and all quota checks pass, a privileged operator may open the
   Groq gate while the emergency shutdown remains active:

   ```sql
   UPDATE public.atlas_groq_limit_config
   SET enabled = true
   WHERE id = 1 AND enabled = false AND compliance_enabled = true
     AND requests_per_minute <= 28 AND requests_per_day <= 950
     AND tokens_per_minute <= 7500 AND tokens_per_day <= 190000
     AND account_requests_per_minute <= 4 AND account_requests_per_day <= 200
     AND account_tokens_per_minute <= 5500 AND account_tokens_per_day <= 30000
     AND EXISTS (SELECT 1 FROM public.atlas_financial_controls
                 WHERE id = 1 AND emergency_shutdown = true)
     AND EXISTS (SELECT 1 FROM public.atlas_verified_metering_rates
                 WHERE model = 'openai/gpt-oss-120b' AND verified_until > now())
   RETURNING enabled;
   ```

   Stop if this returns no row; do not relax any predicate or quota to force
   activation. Only after a second, explicit go-live decision should the
   authorized operator release emergency shutdown through the existing
   Founder control. Generation remains blocked until that approved action.
6. Follow the bounded smoke-test plan below. Stop on the first unexpected
   result; investigate uncertain dispatches and reconcile them before any
   deliberate new request.

## Bounded live smoke-test plan (requires later approval)

Do not run this plan as part of this change. It requires genuine compliance
verification, current independent adult review, confirmed provider pricing and
limits, a named on-call operator, and a separate explicit activation approval.
Use one operator-controlled test account with synthetic learner content only;
do not use real learner details or fabricate an age review. Grant temporary
beta access through the Founder Control Centre only after approval.

1. Confirm the test account's current independent adult review, beta expiry,
   server-selected Pro tier, pricing snapshot, and that no paid subscription
   or payment is created. Confirm the configured 5,500 TPM, 30,000 TPD,
   4 RPM, and 200 RPD learner limits, plus shared limits of 7,500 TPM,
   190,000 TPD, 28 RPM, and 950 RPD. Confirm spending caps and emergency
   controls are unchanged.
2. Run at most five requests, one per rolling minute, stopping immediately on
   any error: ordinary conversation (700); curriculum guidance (1,000);
   roadmap generation (2,000); StudyFlow assessment (1,000); roadmap revision
   (2,000). After generation, approve the fictional roadmap in the tester UI
   and submit synthetic evidence against one saved lesson before requesting
   assessment; those manual steps do not call the model. Use only short
   fictional learner goals, evidence, and roadmap text. Preflight must fit each
   verified input bound plus its full completion cap within 5,500 TPM,
   30,000 TPD, and the shared ceilings. Do not shorten required safety
   instructions or essential learning context to force fit.
3. Verify the operation ID, server-selected completion cap, response status,
   metered input/output/reasoning usage, credit and KES reservation/settlement,
   and saved roadmap state using existing authorized monitoring. Reasoning
   must be counted within output tokens once. Do not log prompts or expose
   another user's usage. Do not automatically retry any uncertain request;
   stop, preserve evidence, and reconcile before deciding whether a new
   operation is appropriate.
4. Stop after these five requests regardless of success. This bounded smoke
   test checks dispatch, quota and accounting behavior only; it is not evidence
   of teaching quality, production readiness, compliance, or broad beta
   acceptance.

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
