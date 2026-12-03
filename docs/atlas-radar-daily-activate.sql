-- MANUAL RELEASE STEP ONLY. Do not put this into migrations or run in CI.
-- First enable the pg_cron and pg_net extensions through the Supabase Dashboard,
-- confirm cron.timezone is UTC, set the Edge Function secret, and create one Vault
-- secret named atlas_radar_refresh_secret with the identical random 64-hex value.
-- Never insert the actual secret in this file.
-- The custom token has only worker-refresh authority, not database authority.
-- Confirm the expected secret exists without exposing its value:
select count(*) as matching_vault_entries from vault.secrets where name = 'atlas_radar_refresh_secret';
-- Initial controlled refresh. Inspect net response and worker logs before scheduling.
select net.http_post(
  url := 'https://isfoizzpfskatsgesnbn.supabase.co/functions/v1/atlas-radar-refresh',
  headers := jsonb_build_object('Content-Type','application/json', 'x-atlas-radar-refresh-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'atlas_radar_refresh_secret')),
  body := '{}'::jsonb, timeout_milliseconds := 30000
) as request_id;
-- Run separately, only after the initial refresh succeeded and timezone was verified:
-- select cron.schedule('atlas-radar-daily-v1','0 3,4,5 * * *', $job$
--   select net.http_post(
--     url := 'https://isfoizzpfskatsgesnbn.supabase.co/functions/v1/atlas-radar-refresh',
--     headers := jsonb_build_object('Content-Type','application/json', 'x-atlas-radar-refresh-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'atlas_radar_refresh_secret')),
--     body := '{}'::jsonb, timeout_milliseconds := 30000
--   );
-- $job$);
-- Safe status query (no secret, no full payload):
-- select edition, attempts, published_at, jsonb_array_length(payload->'items') as headlines from public.atlas_radar_daily_editions order by edition desc limit 7;
-- Rollback schedule only: select cron.unschedule('atlas-radar-daily-v1');
