# Phase 26 — Release audit and scope isolation

Audit baseline: main `5f091cbc634cf7cb085092e0671fc6f3b7d48ef7`, Phase 25 merged. Read-only inspection on 2026-12-01 local time. Vercel reports that exact production build READY. Supabase migration history contains `20261130160825` and `20261130165454`. Neither build readiness nor migration history proves runtime correctness. This patch changes no deployment, production database, payment configuration, provider, subscription or feature flag. Latest isolated CI success was not independently retrieved (the commit workflow endpoint returned no PR-triggered runs). Re-run isolated CI against this patch and capture the run URL.

## Confirmed defect and correction

Previously, `AtlasWorkspace` checked its loaded user/branch scope only for adaptive recommendations. The personal roadmap, profile, evidence and assessment props were still rendered directly, and an in-flight operation could overwrite state after account/branch changes. StudyFlow draft state also remained mounted across a scope change. This is a client-state isolation risk; there is no demonstrated database authorization breach. This patch gates the entire personal StudyFlow panel on its loaded scope, keys drafts per scope, invalidates asynchronous response generations and guards concurrent operations. The loader checks local session identity before/after loading and checks owner, branch and revision on the existing full-row mastery snapshot. No client check replaces RLS. Requests already submitted to the server may still complete; this is not cancellation or refund logic. The general Atlas conversation and credits hooks are outside this narrow correction and still require account-switch testing.

## Release blockers and decisions

| Area | Evidence | Required before release |
| --- | --- | --- |
| Private student data | Scope fix supplied; browser not tested | Isolated tests plus two disposable accounts and rapid branch/account/logout/relogin switches; verify no previous roadmap, draft, assessment, wallet or conversation appears. |
| Content entitlement | `learningEngine.ts` explicitly documents a presentation gate; authored tracks are included in the client bundle | For paid content, implement server-authorized delivery (or explicitly treat authored curriculum as free and charge only for server-enforced services). Do not claim hidden client content is protected. |
| Independent review | Phase 22–25 docs explicitly seed no live reviewer assignments/catalog versions | Review consent, reviewer enrollment/revocation, audit retention, learner/reviewer deletion, rubric quality and sandbox reviewer workflow before enabling reviewed mastery. |
| Database security | Supabase advisors: 23 RLS-without-policy notices, 53 authenticated SECURITY DEFINER notices, leaked-password protection disabled | Classify intentional private/no-client-access tables; review exposed function authorization and grants individually, not blanket revocation; evaluate password protection and plan limitations. Existing alerts are not proof of exploitable issues. |
| AI cost | Existing explicit assessment and wallet test suites; no extra requests in authored/recovery display | Verify server entitlement, spending cap, exhausted-credit denial, failure/refund/reconciliation and provider outage in isolation; no real provider calls without approval. |
| Payments | Migration history includes Stripe/M-Pesa hardening; no live checkout was exercised | Leave payments disabled; use test-mode checkout and verified callback/replay tests before any paid launch. |
| Eligibility/privacy | Migration history includes eligibility and privacy controls | Verify age/consent, moderation, reporting, export/deletion and contact flow with fictional accounts; do not recruit minors until requirements are reviewed. |
| UX and content | Five tracks and 22 modules are implemented, draft content | Review lesson and rubric accuracy; check mobile 320/375px widths, keyboard navigation, low-bandwidth and offline errors, starter completion, unsupported branches, preview/full access. |
| Deployment | Production build READY, migrations recorded | Verify deployed commit/flags/environment and current function versions in dashboard; preserve rollback and database backup; no automatic activation. |

Supabase advisor references: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy ; https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable ; https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection .

## Exit criteria

1. Run `tests/atlas-studyflow-scope.test.ts`, relevant Atlas tests, application and Node TypeScript, ESLint, build and isolated database workflow (all pgTAP and both concurrency suites; no skips). Record exact commit, run URL and outcomes.
2. With a staging/loopback stack and fictional test users, exercise signup/sign-in, first five sessions, StudyFlow generation using a mock provider, approval, evidence, explicit assessment, recovery, review, revocation and refresh. Include account switching during requests and a return to the initial account. Verify credits, privacy and mobile layout. Do not use real student records or production payments.
3. Keep `VITE_ATLAS_LEARNING_PILOT_ENABLED`, `VITE_ATLAS_CURRICULUM_MASTERY_ENABLED`, and `VITE_ATLAS_ADAPTIVE_RECOVERY_ENABLED` off for public production until their relevant gates pass; verify actual values privately. The code defaults off unless explicitly set true. No flag is changed here.
4. Founder approves a limited, supervised, no-payment pilot after core safety checks pass. Target the first 30 participants only after onboarding succeeds for a small initial group. Measure completed starter sessions, first evidence, retention, cost and feedback. Do not promise earnings, certification or readiness for paid work.
5. Feature freeze: no new major features; fix only verified safety, payment, reliability, accessibility and onboarding blockers. Paid launch is a separate decision.

Audit verdict: implementation milestone reached; general public/paid launch NOT APPROVED. Private test readiness is conditional on the checks above. No claim of a complete penetration test or full end-to-end review is made.
