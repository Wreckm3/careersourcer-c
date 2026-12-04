-- Retain historical Radar edition rows while permanently disabling all runtime access.
-- The schedule was installed outside migrations, so remove it defensively when pg_cron exists.
DO $$
DECLARE
  radar_job_id bigint;
BEGIN
  IF pg_catalog.to_regclass('cron.job') IS NOT NULL THEN
    FOR radar_job_id IN
      EXECUTE $query$
        SELECT jobid
        FROM cron.job
        WHERE jobname = $1
           OR command ILIKE '%atlas-radar-refresh%'
      $query$
      USING 'atlas-radar-daily-v1'
    LOOP
      EXECUTE 'SELECT cron.unschedule($1)' USING radar_job_id;
    END LOOP;
  END IF;
END
$$;

DROP FUNCTION IF EXISTS public.atlas_radar_claim_daily_edition(uuid);

REVOKE ALL PRIVILEGES ON TABLE public.atlas_radar_daily_editions FROM service_role;

COMMENT ON TABLE public.atlas_radar_daily_editions IS
  'Historical Atlas Radar editions retained after feature decommissioning; no application access is granted.';
