# Atlas Groq integration status

The request handler now supports the Groq Chat Completions path for
`openai/gpt-oss-120b`. OpenAI remains the explicit rollback provider; there is
no automatic provider switching. Groq remains disabled by default and this
branch has not changed production settings, secrets, pricing, or data.

## Implemented

- Server-only configuration uses `ATLAS_PROVIDER=groq`,
  `ATLAS_MODEL=openai/gpt-oss-120b`, and `GROQ_API_KEY`.
- The request boundary uses GPT-OSS's `o200k_harmony` tokenizer and Harmony chat
  serialization, including the full system instruction and message envelope.
  Strict StudyFlow schemas are separately tokenized and included in the bound.
  Old conversation turns may be trimmed; system instructions and the latest
  learner message are retained, and requests that still exceed the verified
  ceiling fail closed.
- Groq reservations enforce the existing metering snapshot, pricing,
  allowance, emergency shutdown, spending, global quotas, per-account quotas,
  request idempotency, and shared cooldown. Groq's independent adult assurance
  and the existing age declaration are both checked at reservation and again
  immediately before dispatch. A self-declaration, Google identity, Founder
  entitlement, or terms acknowledgement cannot satisfy the provider gate.
- The server derives operation completion allowances: conversation 700,
  curriculum guidance and StudyFlow assessment 1,000, roadmap generation and
  revision 2,000. The same cap is used for input preflight, quota reservation,
  provider dispatch, and verified settlement; reasoning remains included in
  completion usage.
- Groq streaming is normalized to Atlas events. Usage is accepted only when
  input, output, cached, total, response ID, and reasoning-token fields are
  internally consistent. Reasoning tokens remain an audited subset of output.
- StudyFlow uses Groq strict JSON Schema in a non-streaming request. Atlas
  validates the returned JSON against its existing authoritative Zod schemas
  before persistence. There is no JSON-object fallback.
- Provider response IDs are recorded when first observed. Interrupted requests
  remain held for evidence-backed reconciliation through the existing
  financial reconciliation flow, with a Groq wrapper that records reasoning
  usage.
- Incomplete StudyFlow responses are never persisted. A response with a valid
  provider ID and usage is metered once; an unreadable or unpriced response
  remains uncertain and held for reconciliation. Durable request identity
  prevents automatic redispatch of the same operation.

## Default-off gates and remaining prerequisites

No Groq pricing row is seeded. The database config starts with both
`atlas_groq_limit_config.enabled = false` and `compliance_enabled = false`.
The internal default quota values are safeguards, not proof of the limits or
pricing available to a real Groq account.
The 5,500 per-learner TPM proposal changes only the column default. It does not
raise the existing singleton value; any increase requires the reviewed,
compare-and-set operator procedure in
[the controlled beta activation runbook](./atlas-controlled-beta-activation.md).

Before any activation, an authorized rollout must independently confirm:

1. The specific Groq account's plan, current model availability, rate limits,
   pricing, billing method, and spend controls.
2. Privacy, retention, provider terms, and the approved adult-only data
   handling policy. Self-declared adult status is not independent verification.
   The request currently requires a live `adult_18_plus` legacy operator
   review in `eligibility_private.account_reviews`. The forward age-assurance
   migration can replace that only after an independent method has been
   separately reviewed, marked active, and supplied an opaque assertion; it
   seeds neither a method nor an assertion and does not authorise activation.
3. Verified per-token rates and a conservative input ceiling, recorded in
   `atlas_verified_metering_rates`. There are intentionally no seed rates.
4. Synthetic integration tests, isolated database CI, and an authorized adult
   operator's approval. Never use learner data for activation tests.

After those independent reviews, a Founder operator can record compliance
evidence with `atlas_groq_set_compliance`; that function does not itself enable
generation. A separately approved operator must then enable the existing
`atlas_groq_limit_config.enabled` gate and set the server-side provider
configuration. Keep the existing emergency shutdown available.

The current [Groq Services Agreement](https://console.groq.com/docs/legal/services-agreement)
(reviewed 6 December 2026) states that Cloud Services are not for consumer use
and requires a user to be at least 18. Section 6.3 prohibits use that violates
Groq's acceptable-use policy and other listed restrictions; sections 6.1-6.2
require the customer to comply with the agreement and obtain necessary notices
and consents for submitted data. This branch retains independent adult
assurance as an additional CareerSourcer safeguard; it does not change the
default-off state, record a compliance approval, or enable generation.

Rollback is to set the Groq `enabled` gate false, restore the existing
OpenAI provider/model environment, and then remove the Groq server secret after
in-flight requests are handled. Do not delete usage or reconciliation records.

## Validation status

Local Groq/provider/StudyFlow and Atlas tests, app TypeScript, Deno Edge Function
and request-handler integration-test type-check, ESLint, and production build
pass with local placeholder build variables. Isolated database CI run
[95](https://github.com/Wreckm3/careersourcer-c/actions/runs/47511314178)
passed migrations, database lint, pgTAP, the synthetic request-handler test,
collaboration and trusted-assessment concurrency tests, app/payment tests,
Groq adapter tests, age eligibility tests, TypeScript, ESLint, and production
build. The request-handler test covers strict StudyFlow, settlement,
interruption, eligibility, closed-pilot, shutdown, duplicate request, and
cooldown cases. Docker was unavailable locally, so database integration was
validated in the isolated CI stack. No live Groq request or learner data was
used.

References: [Groq text generation](https://console.groq.com/docs/text-chat),
[strict structured outputs](https://console.groq.com/docs/structured-outputs),
[GPT-OSS model card](https://huggingface.co/openai/gpt-oss-120b), and the
[Groq services agreement](https://console.groq.com/docs/legal/services-agreement).
