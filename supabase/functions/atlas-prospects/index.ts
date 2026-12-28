import { createClient } from "npm:@supabase/supabase-js@2.106.1";
import { mayUseAtlasAccount } from "../_shared/atlas/ageEligibility.ts";
import { plan } from "./planner.ts";
import { resolveAtlasEntitlements } from "../_shared/atlas/entitlements.ts";
import { authorized, discover, fromSearch, validate } from "./core.ts";

Deno.serve(async req => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
  };
  const reply = (body: unknown, status = 200) => Response.json(body, { headers, status });
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply({}, 405);
  const Authorization = req.headers.get("Authorization");
  if (!Authorization) return reply({}, 401);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user || user.is_anonymous) return reply({}, 401);
    const [sub, founder, beta, age, generation] = await Promise.all([
      db.from("subscriptions").select("tier,status,current_period_end").eq("user_id",user.id).maybeSingle(),
      db.rpc("has_founder_atlas_entitlement"), db.rpc("has_beta_atlas_entitlement"),
      db.rpc("get_age_eligibility"), db.rpc("atlas_can_generate"),
    ]);
    if ([sub, founder, beta, age, generation].some(r => r.error)) return reply({}, 503);
    if (generation.data !== true || !mayUseAtlasAccount(age.data)) return reply({}, 403);
    const raw = await req.text();
    if (raw.length > 3000) return reply({}, 413);
    const payload = JSON.parse(raw) ?? {};
    if (payload.action === "plan") {
      const { tier } = resolveAtlasEntitlements(sub.data, new Date(), founder.data, beta.data);
      const result = plan(tier, payload.costs);
      if ("error" in result) return reply({}, result.error === "forbidden" ? 403 : 400);
      return reply(result);
    }
    if (!authorized(sub.data, founder.data, beta.data, generation.data, mayUseAtlasAccount(age.data))) return reply({}, 403);
    const input = validate(payload);
    if (!input) return reply({}, 400);
    const key = Deno.env.get("ATLAS_PROSPECTS_BRAVE_KEY");
    const live = key && Deno.env.get("ATLAS_PROSPECTS_LIVE") === "true";
    const rate = await db.rpc("consume_atlas_request", { _limit: 12 });
    if (rate.error || rate.data !== true) return reply({}, rate.error ? 503 : 429);
    return reply(await discover(input, live ? async query => {
      const url = new URL("https://api.search.brave.com/res/v1/web/search");
      url.search = new URLSearchParams({ q: query, count: "20", safesearch: "strict", text_decorations: "false" }).toString();
      const res = await fetch(url, { headers: { "X-Subscription-Token": key! }, redirect: "error", signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error("Search unavailable");
      return fromSearch(await res.json());
    } : undefined));
  } catch (err) { return reply({}, err instanceof SyntaxError ? 400 : 503); }
});
