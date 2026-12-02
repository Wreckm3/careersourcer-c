import { createClient } from "npm:@supabase/supabase-js@2.106.1";
import { getBearerToken, resolveAtlasEntitlements } from "../_shared/atlas/entitlements.ts";
import { RADAR_FEED_SOURCE, RADAR_CACHE_MS, RADAR_MAX_BYTES, normalizeRadarItems, type RadarFeed } from "../_shared/atlas/radarFeed.ts";

const origins = new Set(["https://careersourcer.co.ke", "https://www.careersourcer.co.ke"]);
let cache: RadarFeed | null = null;
let lastAttempt = 0;
let inflight: Promise<RadarFeed> | null = null;
async function boundedText(response: Response): Promise<string> {
  if (!response.body || Number(response.headers.get("content-length")) > RADAR_MAX_BYTES) throw new Error("Feed too large");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, result = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > RADAR_MAX_BYTES) throw new Error("Feed too large");
      result += decoder.decode(value, { stream: true });
    }
    return result + decoder.decode();
  } finally { await reader.cancel().catch(() => {}); }
}
async function retrieve(): Promise<RadarFeed> {
  // Fixed news search, no user details or user-controlled URL, no redirects.
  const endpoint = new URL(RADAR_FEED_SOURCE.url);
  endpoint.search = new URLSearchParams({query: 'sourcecountry:kenya sourcelang:english (technology OR business OR training OR inflation OR "financial literacy" OR entrepreneurship OR innovation OR skills)', mode: "artlist", format: "json", maxrecords: "75", timespan: "7d", sort: "DateDesc"}).toString();
  const response = await fetch(endpoint, { redirect: "error", signal: AbortSignal.timeout(10000), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("News index unavailable");
  const parsed = JSON.parse(await boundedText(response));
  if (!Array.isArray(parsed?.articles)) throw new Error("Unrecognized news index response");
  const now = Date.now();
  return { source: "gdelt-doc", items: normalizeRadarItems(parsed.articles, now), fetchedAt: new Date(now).toISOString(), stale: false };
}
async function getFeed(): Promise<RadarFeed | null> {
  const now = Date.now();
  if (cache && now - Date.parse(cache.fetchedAt) < RADAR_CACHE_MS) return cache;
  if (!inflight && now - lastAttempt >= 60_000) {
    lastAttempt = now;
    inflight = retrieve().then(result => (cache = result)).finally(() => { inflight = null; });
  }
  if (inflight) { try { return await inflight; } catch { /* retain clearly marked recent cache */ } }
  return cache && now - Date.parse(cache.fetchedAt) < 24 * 3600_000 ? { ...cache, stale: true } : null;
}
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
    const [subscription, founder] = await Promise.all([
      db.from("subscriptions").select("tier,status,current_period_end").eq("user_id", auth.user.id).maybeSingle(),
      db.rpc("has_founder_atlas_entitlement"),
    ]);
    if (subscription.error) return reply({ error: "Radar access unavailable" }, 503);
    if (resolveAtlasEntitlements(subscription.data, new Date(), founder.error ? false : founder.data).tier !== "elite") return reply({ error: "Radar requires Pro" }, 403);
    const feed = await getFeed();
    return feed ? reply(feed) : reply({ error: "News index unavailable" }, 503);
  } catch { return reply({ error: "Radar temporarily unavailable" }, 503); }
});
