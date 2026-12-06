# Age declaration and proportionate assurance

CareerSourcer is intended for people aged 13 and over. This implementation
separates an account's self-declared age from independent adult assurance so
that ordinary adult onboarding is not held behind routine manual ID review,
while an adult-only AI provider remains fail-closed.

## Implemented behaviour

| Situation | Product onboarding | Adult-only provider generation |
| --- | --- | --- |
| No declaration | Blocked until a date is declared | Blocked |
| Under 13 | Blocked | Blocked |
| 13–17, no verified guardian consent | Blocked pending the approved guardian process | Blocked |
| 13–17, current verified guardian consent | Allowed on the age-appropriate product path | Blocked |
| Self-declared adult | Allowed for ordinary account onboarding and terms acknowledgement | Blocked until independent adult assurance |
| Conflicting or uncertain information | Blocked pending additional assurance | Blocked |
| Self-declared adult plus current independent adult assurance | Allowed | May pass the eligibility gate; every other activation control still applies |

The browser validates email-signup dates through the server before requesting
an account. Google remains available: its first sign-in reaches the same
authenticated gate rather than putting a date of birth in OAuth or Auth user
metadata. Existing users also use that gate.

The database stores only an immutable age band and, for a person below 18, the
date they become an adult. It does not retain an adult's date of birth. The
under-13 outcome is also immutable so someone cannot retry with a different
date. A correction requires an authenticated, different Founder operator and
creates an audit event; an account holder cannot reset their own declaration.

No date declaration, Google identity, plan, Founder entitlement, or terms
acknowledgement is independent age verification.

## Independent adult assurance

`eligibility_private.account_reviews` remains the current independent adult
gate for Groq. The forward migration adds a future replacement route for an
approved independent assurance method. It accepts only opaque evidence
references and a reviewed-active method record in the private schema; it stores
no ID image, document number, raw date of birth, or verification payload.

There is deliberately no assurance method, assertion, compliance approval, or
generation enablement seeded by the migration. Until a suitable method has
been selected, assessed, and recorded by authorised operations, the legacy
current adult review is the only independent route. An `uncertain`, conflicting,
withdrawn, or suspended result is not eligible and requires additional
assurance rather than an automatic approval.

Routine manual national-ID inspection is not part of this design. If an
exception process is needed, it must be separately approved, proportionate,
restricted, and documented; do not add documents to this database or ask users
to upload them in the app.

## Remaining operational requirements

These are not completed by this migration:

1. Before opening public registration, establish and review a pre-registration
   path for the 13+ check that works for both email and Google. A direct
   Supabase Auth API call can still create an Auth row before the app gate;
   client validation alone is not an account-creation control. The approved
   design should use a short-lived server-issued opaque eligibility token with
   a reviewed Auth hook or equivalent—not DOB or mutable `user_metadata`.
2. Establish a verified guardian-authority and consent workflow for 13–17s,
   including withdrawal, retention, support, child-safety defaults, and a
   no-account alternative where appropriate. The UI intentionally does not
   collect a guardian contact or document.
3. If replacing the legacy adult review, select and privacy-review an
   independent assurance provider/method, test its secure server-side
   ingestion, define uncertainty/conflict escalation, set retention and
   deletion handling, and record the reviewed method with an opaque evidence
   reference. Do not activate it merely by inserting a test record.
4. Test email, Google, direct Auth API, existing-user, correction, guardian
   withdrawal, conflict, provider reservation, and provider-dispatch paths in
   staging. Confirm every caller fails closed and that a rejected request
   consumes neither a rate allowance nor a credit reservation.
5. Obtain legal/privacy review of the age, child-data, notice, retention,
   processor, cross-border, and child-safety approach before release. This
   document is an engineering record, not legal advice.

The Kenya Data Protection Act's child-data provision and applicable ODPC
guidance must be assessed for the actual product and processing purposes. The
current [Groq Services Agreement](https://console.groq.com/docs/legal/services-agreement)
(reviewed 6 December 2026) says Cloud Services are not for consumer use and
requires users to be 18 or older. Section 6.3 prohibits use that violates its
acceptable-use policy and other listed restrictions; sections 6.1-6.2 require
the customer to comply with the agreement and obtain necessary notices and
consents for submitted data. Those provider terms support the adult-only Groq
gate; the independent adult-assurance mechanism remains CareerSourcer's
additional safeguard.
