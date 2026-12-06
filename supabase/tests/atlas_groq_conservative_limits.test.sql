BEGIN;
SELECT plan(16);

SELECT is((SELECT requests_per_minute FROM public.atlas_groq_limit_config WHERE id=1),28,'fresh configuration uses buffered global RPM');
SELECT is((SELECT requests_per_day FROM public.atlas_groq_limit_config WHERE id=1),950,'fresh configuration uses buffered global RPD');
SELECT is((SELECT tokens_per_minute FROM public.atlas_groq_limit_config WHERE id=1),7500,'fresh configuration uses buffered global TPM');
SELECT is((SELECT tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),190000,'fresh configuration uses buffered global TPD');
SELECT is((SELECT account_requests_per_minute FROM public.atlas_groq_limit_config WHERE id=1),4,'per-account RPM guard is retained');
SELECT is((SELECT account_requests_per_day FROM public.atlas_groq_limit_config WHERE id=1),200,'per-account RPD guard is retained');
SELECT is((SELECT account_tokens_per_minute FROM public.atlas_groq_limit_config WHERE id=1),2000,'independent per-account TPM guard is retained');
SELECT is((SELECT account_tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),30000,'per-account TPD guard is tightened to the reviewed default');
SELECT is((SELECT enabled FROM public.atlas_groq_limit_config WHERE id=1),false,'provider stays disabled');
SELECT is((SELECT compliance_enabled FROM public.atlas_groq_limit_config WHERE id=1),false,'compliance stays disabled');
SELECT is(public.atlas_groq_input_cap(700),1300,'preflight respects lower per-account TPM including reserved output');

-- Exercise the migration's reapplication policy with independently stricter
-- operator settings. This transaction leaves the original fixture intact.
UPDATE public.atlas_groq_limit_config SET requests_per_minute=7, requests_per_day=80,
  tokens_per_minute=2500, tokens_per_day=10000 WHERE id=1;
UPDATE public.atlas_financial_controls SET emergency_shutdown=true WHERE id=1;
UPDATE public.atlas_groq_limit_config
SET requests_per_minute=LEAST(requests_per_minute,28), requests_per_day=LEAST(requests_per_day,950),
  tokens_per_minute=LEAST(tokens_per_minute,7500), tokens_per_day=LEAST(tokens_per_day,190000)
WHERE id=1;
SELECT is((SELECT requests_per_minute FROM public.atlas_groq_limit_config WHERE id=1),7,'stricter configured RPM is not increased');
SELECT is((SELECT requests_per_day FROM public.atlas_groq_limit_config WHERE id=1),80,'stricter configured RPD is not increased');
SELECT is((SELECT tokens_per_minute FROM public.atlas_groq_limit_config WHERE id=1),2500,'stricter configured TPM is not increased');
SELECT is((SELECT tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),10000,'stricter configured TPD is not increased');
SELECT is((SELECT emergency_shutdown FROM public.atlas_financial_controls WHERE id=1),true,'quota clamp does not release emergency shutdown');

SELECT * FROM finish();
ROLLBACK;
