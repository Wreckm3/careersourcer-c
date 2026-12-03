# Collaboration Hub recruitment: unfinished draft

This branch is incomplete and must not be merged or deployed. The migration is deliberately named `.sql.wip` so the Supabase migration runner cannot apply it. Its existing tests have been partially adapted to the proposed API and will not pass against a database without the draft migration.

The draft adds hub navigation, a team-discovery/application form, a personal applications view, manager recruitment settings, and a proposed extension to team join requests. These have not been verified against an isolated database. Existing private workspace and Pool safety code is retained.

Before enabling the migration or shipping this branch:

- Complete the public team profile and explicitly public branch, project summary, experience requirements and application instructions; implement discovery filters.
- Add motivation, optional experience and availability, and an application preview, with bounded client and server validation and accessibility/focus handling.
- Implement an incoming applications dashboard with authorized applicant usernames, complete application details and confirmation for approval/decline. Verify that declined and private-team applications remain correctly named and visible only to authorized users.
- Finish and audit the migration and tests: legacy RPC denial, all validation, rate limits, duplicate and concurrent application/approval handling, capacity, expiry, invitation compatibility, RLS and cross-team isolation. Do not modify historical migrations. Review the draft migration for complete security and data compatibility before renaming it back to `.sql`.
- Run the local Supabase database lint, pgTAP and concurrency suites, TypeScript, ESLint and production build. Verify the complete flow with disposable accounts and mobile/desktop browser checks. Push an updated branch and require isolated database CI to pass.

Do not apply this draft to production. No production database or deployment was changed by this work.
