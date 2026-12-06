BEGIN;
SELECT plan(13);

-- Actual column defaults for a newly provisioned singleton.
SELECT is((SELECT column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='atlas_groq_limit_config' AND column_name='account_requests_per_minute'),'4','new learner RPM default');
SELECT is((SELECT column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='atlas_groq_limit_config' AND column_name='account_requests_per_day'),'200','new learner RPD default');
SELECT is((SELECT column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='atlas_groq_limit_config' AND column_name='account_tokens_per_minute'),'5500','proposed new learner TPM default');
SELECT is((SELECT column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='atlas_groq_limit_config' AND column_name='account_tokens_per_day'),'30000','new learner TPD default');

-- The default-only migration does not silently increase the existing TPM cap.
SELECT is((SELECT account_requests_per_minute FROM public.atlas_groq_limit_config WHERE id=1),4,'existing per-user RPM remains unchanged');
SELECT is((SELECT account_requests_per_day FROM public.atlas_groq_limit_config WHERE id=1),200,'existing per-user RPD remains unchanged');
SELECT is((SELECT account_tokens_per_minute FROM public.atlas_groq_limit_config WHERE id=1),2000,'existing per-user TPM is not increased');
SELECT is((SELECT account_tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),30000,'existing per-user daily maximum is tightened');
SELECT is((SELECT enabled FROM public.atlas_groq_limit_config WHERE id=1),false,'default change does not enable provider');
SELECT is((SELECT compliance_enabled FROM public.atlas_groq_limit_config WHERE id=1),false,'default change does not enable compliance');
SELECT is(public.atlas_groq_input_cap(700),1300,'existing cap continues to reserve the full completion');

-- Simulate an explicitly reviewed operator increase in this transaction only.
UPDATE public.atlas_groq_limit_config SET account_tokens_per_minute=5500 WHERE id=1;
SELECT is(public.atlas_groq_input_cap(700),4800,'reviewed 5500 TPM leaves 4800 input tokens after completion');
UPDATE public.atlas_groq_limit_config SET account_tokens_per_day=9000 WHERE id=1;
UPDATE public.atlas_groq_limit_config SET account_tokens_per_day=LEAST(account_tokens_per_day,30000) WHERE id=1;
SELECT is((SELECT account_tokens_per_day FROM public.atlas_groq_limit_config WHERE id=1),9000,'daily clamp preserves stricter existing values');

SELECT * FROM finish();
ROLLBACK;
