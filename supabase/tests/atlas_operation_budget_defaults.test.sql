BEGIN;
SELECT plan(11);

SELECT is(
  (SELECT column_default::integer FROM information_schema.columns
   WHERE table_schema='public' AND table_name='atlas_groq_limit_config'
     AND column_name='account_tokens_per_minute'),
  5500,
  'the proposed learner TPM applies only as the future-row default'
);
SELECT is((SELECT account_tokens_per_minute FROM public.atlas_groq_limit_config WHERE id=1),
  2000, 'the existing singleton TPM restriction is not increased');
SELECT is((SELECT account_requests_per_minute FROM public.atlas_groq_limit_config WHERE id=1),
  4, 'existing per-learner RPM is preserved');
SELECT is((SELECT account_requests_per_day FROM public.atlas_groq_limit_config WHERE id=1),
  200, 'existing per-learner RPD is preserved');
SELECT is((SELECT account_tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),
  30000, 'the per-learner daily token ceiling remains 30,000');
SELECT is((SELECT tokens_per_minute FROM public.atlas_groq_limit_config WHERE id=1),
  7500, 'the shared TPM ceiling remains 7,500');
SELECT is((SELECT tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),
  190000, 'the shared TPD ceiling remains 190,000');
SELECT is((SELECT requests_per_minute FROM public.atlas_groq_limit_config WHERE id=1),
  28, 'the shared RPM ceiling remains 28');
SELECT is((SELECT requests_per_day FROM public.atlas_groq_limit_config WHERE id=1),
  950, 'the shared RPD ceiling remains 950');
SELECT is((SELECT enabled FROM public.atlas_groq_limit_config WHERE id=1),
  false, 'the proposed quota default does not enable Groq');
SELECT is((SELECT compliance_enabled FROM public.atlas_groq_limit_config WHERE id=1),
  false, 'the proposed quota default does not change compliance approval');

SELECT * FROM finish();
ROLLBACK;
