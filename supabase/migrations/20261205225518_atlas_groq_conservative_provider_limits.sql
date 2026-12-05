-- Apply only lower (more conservative) global limits. Operator-configured
-- values below these ceilings must never be raised by this migration. The
-- independent per-account guard, provider enable, compliance, cooldown,
-- pricing and emergency controls are intentionally untouched.
ALTER TABLE public.atlas_groq_limit_config
  ALTER COLUMN requests_per_minute SET DEFAULT 28,
  ALTER COLUMN requests_per_day SET DEFAULT 950,
  ALTER COLUMN tokens_per_minute SET DEFAULT 7500,
  ALTER COLUMN tokens_per_day SET DEFAULT 190000;

UPDATE public.atlas_groq_limit_config
SET requests_per_minute = LEAST(requests_per_minute, 28),
    requests_per_day = LEAST(requests_per_day, 950),
    tokens_per_minute = LEAST(tokens_per_minute, 7500),
    tokens_per_day = LEAST(tokens_per_day, 190000)
WHERE id = 1;
