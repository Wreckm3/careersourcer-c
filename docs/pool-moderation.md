# Pool safety: first moderation increment

Baseline `f2332e49914ec6b41b0f1fc8e16643741a4fe560`. Do not apply to production before isolated CI passes and migration/frontend rollout are coordinated.

## What ships

- Mutual Pool discovery hiding at the database policy level, with owner-only hiding preferences and unhide controls. No change to existing safe-column grants or team membership permissions. Incoming hiding records cannot be listed or modified by the target. This is not a platform-wide block. The target may infer a change in visibility.
- A minimal report queue for visible Pool profiles. The reporter chooses a category; there is no free-text allegation or evidence upload. Only the reporter can read their own cases via the learner API. Operator status changes are restricted to service/database roles. One open case per reporter/target pair; at most 10 accepted reports per UTC day, with a transactional counter. No automatic suspension or adverse action. Report before hiding a profile if both actions are desired.
- Reporting defaults OFF in the database. Do not enable without a trained operator, monitored support and escalation channel, documented retention, review, evidence and appeal procedures, and age-appropriate protections. Hiding can work independently. This increment does not provide an in-app moderator dashboard, team-message reporting, global suspensions, or a full blocking system.

## Operator review

Keep case records restricted. Use the Supabase dashboard table editor (authorized operators only) to review `pool_reports` with `status = open` or `reviewing`. Record case ID, reviewer, timestamps, verified evidence, decision, reason and appeal/response in a separate restricted case log; never treat an accusation alone as proof. Update `status` to `reviewing`, then `resolved` or `dismissed` only after actual review. Do not expose the reporter to the target. The current queue has no narrative/evidence or immutable action audit table, so resolve that operational gap before opening reporting. Both reporter and target FKs restrict account deletion; incorporate case retention/anonymization into the account deletion design. Keep report intake closed until monitored. Operator-only switch: `update public.pool_moderation_settings set reporting_enabled=true where id;`. Do not activate during this engineering phase.

## Required before wider beta

Implement and test server-enforced account restrictions; coordinated blocking semantics for invitations by ID/email, pending invitation acceptance, membership, messages, shared projects and storage; report/block entry points for team surfaces; incident escalation, appeals, audit logging, reliable report follow-up, account/age/guardian safeguards. Existing team invitation and message throttles are not a complete moderation system. Hiding cards cannot erase cached copies or stop other accounts. A block is not an emergency response. Keep collaboration access limited to controlled testing until those gates are met.

## Verification

Run all existing isolated database and application CI, plus the new pgTAP suite. After CI passes, inspect exact migration and production baseline; apply only the reviewed migration, then confirm RLS, column grants, reporting OFF and deployment alignment. Test with disposable accounts: mutual card hiding, own unhide, cross-account denial, report disabled, duplicate/limit rejection and account switching. Test account-scoped UI state, keyboard/mobile behavior, and shared teams still working. No live report or account changes needed to test. No API spend or new dependencies.
