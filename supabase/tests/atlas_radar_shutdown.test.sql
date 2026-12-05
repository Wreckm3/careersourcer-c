BEGIN;
SELECT plan(7);

CREATE FUNCTION pg_temp.atlas_radar_schedule_is_disabled()
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  radar_job_exists boolean;
BEGIN
  -- pg_cron is enabled only in environments where the former schedule existed.
  IF pg_catalog.to_regclass('cron.job') IS NULL THEN
    RETURN true;
  END IF;

  EXECUTE $query$
    SELECT EXISTS (
      SELECT 1
      FROM cron.job
      WHERE jobname = 'atlas-radar-daily-v1'
         OR command ILIKE '%atlas-radar-refresh%'
    )
  $query$
  INTO radar_job_exists;

  RETURN NOT radar_job_exists;
END;
$$;

SELECT ok(
  pg_catalog.to_regclass('public.atlas_radar_daily_editions') IS NOT NULL,
  'historical Radar edition archive is retained'
);
SELECT ok(
  (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid = 'public.atlas_radar_daily_editions'::regclass),
  'historical Radar edition archive remains protected by RLS'
);
SELECT ok(
  pg_temp.atlas_radar_schedule_is_disabled(),
  'Radar refresh schedule is disabled'
);
SELECT ok(
  pg_catalog.to_regprocedure('public.atlas_radar_claim_daily_edition(uuid)') IS NULL,
  'Radar claim runtime entry point is removed'
);
SELECT ok(
  NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'SELECT')
  AND NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'INSERT')
  AND NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'UPDATE')
  AND NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'DELETE')
  AND NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'TRUNCATE')
  AND NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'REFERENCES')
  AND NOT has_table_privilege('service_role', 'public.atlas_radar_daily_editions', 'TRIGGER'),
  'service role cannot access the historical Radar archive at runtime'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.atlas_radar_daily_editions', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.atlas_radar_daily_editions', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.atlas_radar_daily_editions', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.atlas_radar_daily_editions', 'DELETE')
  AND NOT has_table_privilege('authenticated', 'public.atlas_radar_daily_editions', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.atlas_radar_daily_editions', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.atlas_radar_daily_editions', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.atlas_radar_daily_editions', 'DELETE'),
  'client roles cannot access the historical Radar archive'
);

INSERT INTO public.atlas_radar_daily_editions (
  edition,
  attempts,
  last_attempt_at,
  claim_id,
  payload,
  published_at
)
VALUES (
  DATE '2000-01-01',
  1,
  now(),
  'ad100000-0000-4000-8000-000000000001',
  '{"items":[{"title":"Archived Radar edition"}]}'::jsonb,
  now()
);

SELECT is(
  (
    SELECT payload->'items'->0->>'title'
    FROM public.atlas_radar_daily_editions
    WHERE edition = DATE '2000-01-01'
  ),
  'Archived Radar edition',
  'historical Radar edition records remain intact after shutdown'
);

SELECT * FROM finish();
ROLLBACK;
