# Age declarations

Age eligibility is self-declared, not independently verified. Dates are checked
against the current UTC server date. A leap-day birth becomes eligible on
March 1 in a non-leap year. An adult declaration stores only the status and
time of declaration. For a minor, the date they turn 18 is also retained so
eligibility can change on the correct day. This date can reveal the birth
date. It is removed at the next eligibility check on or after that date.

The app asks for a date at email registration and requires an authenticated
declaration after sign-in, including Google OAuth and existing accounts. When
email confirmation means there is no immediate session, the date is discarded
and requested again after confirmation. The Supabase Auth account can be
created directly before onboarding; completion of the declaration is enforced
by the app and the Groq-specific server and reservation guards, not by an Auth
signup hook. No date belongs in Auth metadata, browser storage, or model input.

For an incorrect declaration, support should authenticate the request and
arrange for a different authorized Founder operator to call
`public.reset_age_declaration(user_id)` using their own authenticated session.
The function records the operator, account and time, removes the declaration,
and the account holder must declare again. Operators cannot reset their own
declaration. This process does not independently verify age.

The current production provider is still OpenAI; the pending Groq branch must
retain both the provider guard and the protected reservation wrapper when
integrated. Account eligibility does not replace provider terms, pilot controls,
or any required assessment of minor safety and privacy obligations.
