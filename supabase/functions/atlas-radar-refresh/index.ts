import { createClient } from "npm:@supabase/supabase-js@2.106.1";
import { radarEdition, retrieveDailyRadar, validRadarRefreshSecret } from "../_shared/atlas/radarDaily.ts";

Deno.serve(async req => {
  const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (!validRadarRefreshSecret(Deno.env.get("ATLAS_RADAR_REFRESH_SECRET"), req.headers.get("x-atlas-radar-refresh-secret"))) return reply({ error: "Unauthorized" }, 401);
  if (Deno.env.get("ATLAS_RADAR_DAILY_ENABLED") !== "true") return reply({ error: "Daily refresh is disabled" }, 503);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "Refresh unavailable" }, 503);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  try {
    const claim = crypto.randomUUID();
    const { data: edition, error: claimError } = await db.rpc("atlas_radar_claim_daily_edition", { _claim_id: claim });
    if (claimError) return reply({ error: "Edition claim unavailable" }, 503);
    if (!edition) return reply({ status: "skipped", reason: "Published, busy or retry limit reached" });
    if (typeof edition !== "string" || edition !== radarEdition(Date.now())) return reply({ error: "Edition changed" }, 409);
    const feed = await retrieveDailyRadar();
    if (radarEdition(Date.parse(feed.fetchedAt)) !== edition) return reply({ error: "Edition changed during retrieval" }, 409);
    // Only the current claim can publish; older workers cannot overwrite newer ones.
    const { data: saved, error: saveError } = await db.from("atlas_radar_daily_editions")
      .update({ payload: feed, published_at: feed.fetchedAt }).eq("edition", edition).eq("claim_id", claim).is("payload", null).select("edition").maybeSingle();
    if (saveError || !saved) return reply({ error: "Edition could not be published" }, 503);
    const cutoff = radarEdition(Date.now() - 7 * 86400_000);
    const { error: cleanupError } = await db.from("atlas_radar_daily_editions").delete().lt("edition", cutoff);
    if (cleanupError) console.warn("Atlas Radar old-edition cleanup failed");
    return reply({ status: "published", edition, count: feed.items.length });
  } catch {
    // The claim remains retryable after its cooldown. Never log headers or secrets.
    return reply({ error: "Daily news retrieval unavailable" }, 503);
  }
});
