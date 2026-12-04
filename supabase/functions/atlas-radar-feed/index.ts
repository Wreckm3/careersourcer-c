import { createClient } from "npm:@supabase/supabase-js@2.106.1";
import { getBearerToken, resolveAtlasEntitlements } from "../_shared/atlas/entitlements.ts";
import { dailyFeedForReader, radarEdition } from "../_shared/atlas/radarDaily.ts";

const origins = new Set(["https://careersourcer.co.ke", "https://www.careersourcer.co.ke"]);
Deno.serve(async req => {
  const origin = req.headers.get("Origin");
  const headers: Record<string, string> = { "Vary": "Origin", "Content-Type": "application/json", "Cache-Control": "private, no-store" };
  if (origin && origins.has(origin)) Object.assign(headers, { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" });
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers });
  if (origin && !origins.has(origin)) return reply({ error: "Origin not allowed" }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (Deno.env.get("ATLAS_RADAR_LIVE_ENABLED") !== "true") return reply({ error: "News index is not enabled" }, 503);
  const token = getBearerToken(req.headers.get("Authorization"));
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!token) return reply({ error: "Sign in first" }, 401);
  if (!url || !anon) return reply({ error: "Radar unavailable" }, 503);
  try {
    const db = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data: auth, error } = await db.auth.getUser(token);
    if (error || !auth.user || auth.user.is_anonymous) return reply({ error: "Sign in first" }, 401);
    const [subscription, founder, beta] = await Promise.all([
      db.from("subscriptions").select("tier,status,current_period_end").eq("user_id", auth.user.id).maybeSingle(),
      db.rpc("has_founder_atlas_entitlement"),
      db.rpc("has_beta_atlas_entitlement"),
    ]);
    if (subscription.error) return reply({ error: "Radar access unavailable" }, 503);
    if (resolveAtlasEntitlements(
      subscription.data,
      new Date(),
      founder.error ? false : founder.data,
      beta.error ? false : beta.data,
    ).tier !== "elite") return reply({ error: "Radar requires Pro" }, 403);
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceKey) return reply({ error: "Radar unavailable" }, 503);
    const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const now = Date.now();
    const { data: edition, error: readError } = await service.from("atlas_radar_daily_editions")
      .select("edition,payload").lte("edition", radarEdition(now)).not("payload", "is", null).order("edition", { ascending: false }).limit(1).maybeSingle();
    if (readError) return reply({ error: "News index unavailable" }, 503);
    const feed = edition ? dailyFeedForReader(edition.payload, edition.edition, now) : null;
    return feed ? reply(feed) : reply({ error: "No recent daily edition available" }, 503);
  } catch { return reply({ error: "Radar temporarily unavailable" }, 503); }
});
