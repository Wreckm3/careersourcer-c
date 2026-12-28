# Atlas Pro client research

Atlas → Learning → Find clients. Uses the existing elite plan (Pro, KSh 499/month) and existing complimentary Pro entitlements. No checkout changes. The authenticated edge function checks the subscription, grant, generation eligibility and account gates before any lookup. It shares the existing 12 requests per minute counter. The proposal prompt goes through ordinary metered Atlas chat only when the learner sends it. The sample pitch is a template.

## Release

Deploy atlas-prospects with JWT verification and its shared imports before publishing the frontend. No migration. The shipped directory covers Nairobi restaurants only. Business websites checked December 2026, refresh manually. Do not imply customer interest. The Maps link opens an external search. Manual input is text only and no arbitrary URLs are fetched. Outreach stages are per account and host on this browser. Only the stage is retained locally, not the search response. No automated outreach.

Optional live search uses Brave Web Search. Disabled by default. Before enabling, obtain a suitably licensed key, enforce a spending limit on the dedicated provider account and approve the separate search budget. The Atlas model budget does not cover this external service. Configure ATLAS_PROSPECTS_BRAVE_KEY and ATLAS_PROSPECTS_LIVE=true as function secrets only. Disable the live flag to revert. Only city and sector go to search. Up to 20 search pages, one per domain, may include directories. Snippets are untrusted. The learner verifies the business and enters their own observation before preparing an AI prompt.

Run node --test tests/atlas-prospects.test.ts on Node 24. Smoke test with Free, Plus, Pro and expired Pro accounts. Confirm non-Pro direct requests return 403, manual mode works without credentials, upstream timeouts show the fallback label, and no prompt is sent automatically.
