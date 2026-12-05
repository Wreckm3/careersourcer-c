-- Future singleton rows receive the reviewed per-learner policy. Existing
-- values might be intentional operator overrides: no limit is increased by
-- this migration. A TPM increase requires an explicit, audited operator
-- decision and a compare-and-set against the reviewed current value.
-- Provider, compliance, financial, and emergency controls are unchanged.
ALTER TABLE public.atlas_groq_limit_config
  ALTER COLUMN account_requests_per_minute SET DEFAULT 4,
  ALTER COLUMN account_requests_per_day SET DEFAULT 200,
  ALTER COLUMN account_tokens_per_minute SET DEFAULT 4000,
  ALTER COLUMN account_tokens_per_day SET DEFAULT 30000;

-- The reviewed daily budget is stricter than the old default. Keep any even
-- lower operator-set limit and do not alter any other setting.
UPDATE public.atlas_groq_limit_config
SET account_tokens_per_day = LEAST(account_tokens_per_day, 30000)
WHERE id = 1;
