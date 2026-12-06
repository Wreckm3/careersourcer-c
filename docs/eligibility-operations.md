# Account eligibility and consent operations

## Current engineering boundary

The product target remains 13+ with no upper age cap. The current code enforces
these paths in the app and in the Atlas request handler:

- Under 13: no completed product onboarding or Atlas access.
- Ages 13–17: a live, verified parent/guardian-consent review is required for
  product onboarding. Groq generation remains unavailable regardless.
- Adults: an immutable self-declaration permits ordinary account onboarding and
  terms acknowledgement; it is not independent age verification.
- Groq: a current independently assured adult record is required at both
  reservation and dispatch. The legacy operator review remains the only usable
  source until a separately reviewed assurance method is actually configured.

The migration adds no identity-document upload, guardian contact field, raw
DOB column, assurance assertion, reviewed assurance method, terms version,
compliance record, provider key, pricing record, or generation activation. It
does not change payment, Founder, credit, spending-cap, rate-limit, emergency
shutdown, or default-off provider settings.

`eligibility_private` remains non-exposed. Evidence fields are opaque case or
assurance references only; they must never contain names, dates of birth,
documents, credentials, prompt text, or a legal conclusion.

## Operational work still required before release

1. Obtain legal and privacy review of the real processing: controller and
   notices, lawful basis, children's data, guardian authority/consent,
   minimisation, retention/deletion, processors, cross-border transfers, DPIA,
   child-safety response, and support escalation. This is a release decision,
   not an approval created by this migration.
2. Establish a pre-registration 13+ flow for both email and Google. The app
   preflight and post-login gate do not stop a caller from creating an Auth row
   directly. A reviewed server-side, short-lived opaque eligibility token plus
   an Auth hook (or equivalent) is needed before public registration; do not
   pass DOB or rely on mutable Auth metadata.
3. Implement the verified guardian authority/consent workflow for 13–17s,
   including scope/version, withdrawal, expiry, correction, retention, support,
   no-account alternatives, and age-appropriate defaults. Do not replace it
   with a child checkbox or a code sent to an unverified email address.
4. If replacing routine adult review, select an independent, document-minimising
   assurance provider/method; complete privacy/security/procurement review;
   secure service-only ingestion; test conflict and uncertainty escalation; and
   formally record the reviewed method. Do not insert a production assertion or
   mark a method active until those steps are complete.
5. Test staging flows for email, Google, direct Auth, existing accounts,
   correction, under-13, guardian withdrawal, assurance expiry/conflict,
   terms acknowledgement, Atlas reservation, and immediate pre-dispatch
   recheck. Verify denials consume no rate quota, credit, or provider capacity.
6. Before enabling teen collaboration, implement moderation, blocking,
   reporting, follow-up, safety escalation, and age-appropriate discovery.
   Keep collaboration and payment decisions separate from this eligibility
   work.
7. Before any Groq activation, separately confirm the current provider plan,
   model availability, pricing, rate limits, spend controls, retention,
   applicable model terms, adult-only data policy, and synthetic testing. Use
   `atlas_groq_set_compliance` only after real review and leave the independent
   `enabled` gate off until a separately approved rollout.

## Requirement classification

### Provider requirements

Groq's current [Services Agreement](https://console.groq.com/docs/legal/services-agreement)
(reviewed 6 December 2026), section 2, requires users to be at least 18 to
access or use Cloud Services. Section 6.3 prohibits use that violates Groq's
acceptable-use policy and other listed restrictions; sections 6.1-6.2 require
the customer to comply with the agreement and obtain necessary notices and
consents for submitted data. This makes an adult-only Groq path a provider
requirement for this integration. The independently assured route is a
CareerSourcer safeguard, not a verification method specified by the agreement.
The agreement does not require routine national-ID collection.

### Legal and regulatory matters requiring review

Kenya's Data Protection Act and ODPC children's-data guidance require an
application-specific legal/privacy assessment. The implementation preserves
the engineering controls needed for that work but does not itself determine a
lawful basis, consent validity, retention period, or cross-border safeguard.

### CareerSourcer policy choices

The 13+ minimum, no upper age cap, no routine document upload, conservative
adult-only Groq route, default-off generation, opaque-evidence storage,
Founder separation, and stricter internal caps are CareerSourcer choices. They
may be retained or changed only through an approved review; they are not
represented here as statutory rules.

## Sources

- Kenya Data Protection Act 2019, s. 33: https://odpc.go.ke/wp-content/uploads/2024/02/TheDataProtectionAct__No24of2019.pdf
- ODPC guidance on children's data: https://www.odpc.go.ke/wp-content/uploads/2025/11/ODPC-%E2%80%93-Guidance-Note-for-Processing-Childrens-Data.pdf
- Supabase Before User Created hook: https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook
- Groq Services Agreement: https://console.groq.com/docs/legal/services-agreement

Internal engineering and operations record; not legal advice or an effective
public policy.
