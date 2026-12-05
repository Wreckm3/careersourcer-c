-- Propose a 5,500-token learner TPM default for future rows only. Preserve the
-- singleton's existing quota and any intentional operator-set restrictions.
ALTER TABLE public.atlas_groq_limit_config
  ALTER COLUMN account_tokens_per_minute SET DEFAULT 5500;
