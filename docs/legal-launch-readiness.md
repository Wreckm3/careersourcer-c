# CareerSourcer legal launch readiness

Status: internal review draft, not legal advice, not effective policies. Repository baseline: `e534b458491eca3d6a1947d7da4055559c769c0f` (28 November 2026).

## Preview the draft pages

Run the existing Vite development server (`npm run dev`) and open `/legal-review/privacy`, `/legal-review/terms` and `/legal-review/payments`. These exact routes are reachable only in development builds, outside the authenticated app providers. They are not linked from public routes, do not collect consent, and do not change production behavior. Do not convert them into published notices until the launch gates below are satisfied. The content is intentionally explicit about unresolved matters.

## Data inventory and decisions needed

| Data | Observed source or processing | Required action |
|---|---|---|
| Email, name, authentication | Auth.tsx, profiles, Supabase Auth, Google OAuth | Verify actual provider/region, lawful bases, account deletion and access controls. |
| Progress and learning history | useProgress.tsx, local storage and user_progress | Document retention, test account switching and shared-device cleanup. |
| Atlas memory and chat | memoryService.ts, atlas Edge Function, configured OpenAI provider | Confirm actual provider terms, training/retention settings, data transfers, access and deletion; minimize context and disclose before use. |
| Pool profiles and optional contacts | Pool.tsx, authenticated read-all RLS previously observed | Restrict unnecessary contact exposure; implement abuse reporting, blocking and age-appropriate protections. Do not expand public use until verified. |
| Team projects and attachments | CollaborationWorkspace.tsx and private storage | Define retention, deletion, membership revocation, reporting and shared-work ownership. |
| Payment records and phone numbers | Pricing.tsx, M-Pesa backend, Stripe backend | Keep checkout disabled until verified transaction status, rate limits and reconciliation are tested; confirm retention and refund handling. |
| Hosting and diagnostics | Vercel, Supabase, provider logs; Google fonts in index.html | Confirm actual analytics, logs, vendors, contracts and locations. Do not claim absence of tracking, a particular retention duration or domestic storage without verification. |

## Release blockers (owner review required)

1. Identify the actual legal controller and supplier, business address and monitored contact for privacy/support. Test receipt and response; do not invent contact details or imply company registration.
2. Determine ODPC registration classification, including education-sector mandatory registration rules. Establish lawful bases per purpose and processor contracts, retention periods, transfer safeguards, and whether a DPIA is required. Assess high-risk child data, AI profiling and collaboration exposure.
3. Keep no upper age cap. Establish proportionate age assurance and verifiable guardian consent where required before collecting children's personal data; do not treat a checkbox, client-only UI or a self-reported age as sufficient verification. No new collection of identity documents without necessity and review. Set age-appropriate defaults and moderation safeguards. Consider allowing only anonymous public learning while the account safeguards are unfinished; do not claim such a restriction is implemented.
4. Build server-enforced account eligibility and a versioned terms acknowledgement (separate any optional processing consent). Cover email signup, Google first-time sign-in, direct API paths, existing users and withdrawal. Record only necessary evidence. An acceptance checkbox is not a lawful basis for every purpose.
5. Set up a real request handling workflow for access, correction, deletion, restriction, objection, portability and withdrawal as applicable. Verify identity proportionately, keep a restricted case log, use applicable statutory deadlines, handle shared records/financial retention/backups, revoke sessions, and test deletion with fixtures. Do not expose a destructive self-service endpoint prematurely.
6. Decide actual commercial terms and cancellation/refund policy. Provide a durable copy of the agreement and necessary disclosures before/after checkout as required by law. Test duplicate payments, refunds, expiry, cancellation and receipts. Fix checkout's existing same-tier false-success bug first.
7. Establish incident and abuse response, escalation and regulatory notification procedure; test it. Complete full authenticated security and browser checks. Verify backup restoration. Obtain legal review of final notice and agreement.
8. Only then publish effective dated notices with verified contacts and links in landing, signup (before data collection), pricing (before payment), account settings and relevant optional-sharing surfaces. Ensure both signup methods and existing accounts are covered by appropriate server controls. Add final public routes and sitemap entries, not the internal review routes.

## References for review

- Kenya Data Protection Act 2019: https://www.odpc.go.ke/data-protection-laws-kenya/ (in particular sections 25, 26, 29, 30, 31, 32, 33, and applicable transfer and security obligations).
- ODPC guidance on education, children's data and registration: https://www.odpc.go.ke/guidelines-2/
- ODPC registration portal: https://dataportal.odpc.go.ke/
- ODPC data-subject rights: https://odpc.go.ke/rights-of-a-data-subject/
- ODPC complaint channel: https://www.odpc.go.ke/file-a-complaint/
- Kenya Consumer Protection Act 2012, internet agreements and applicable consumer remedies: https://parliament.go.ke/sites/default/files/2017-06/ConsumerProtectionActNo46of2012.pdf

## Test checklist

- Development: all three draft routes render with a visible review-only banner, cross-navigation works, no account or external AI/payment requests are made by these pages.
- Production: all three draft paths resolve to the existing not-found route, not to policy content; production routes remain unchanged.
- Run TypeScript checks, ESLint, existing database validation and production build. Verify local browser rendering and network calls. No production migration, payment or AI calls are required by this change.
