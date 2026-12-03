import { RADAR_FEED_SOURCE, RADAR_MAX_BYTES, normalizeRadarItems, parseRadarFeed, type RadarFeed } from "./radarFeed.ts";

export const RADAR_MAX_EDITION_AGE_MS = 48 * 60 * 60 * 1000;
export const RADAR_DAILY_QUERY = 'sourcecountry:kenya sourcelang:english ("financial literacy" OR inflation OR savings OR banking OR budget OR "interest rates" OR business OR entrepreneurship OR "digital economy" OR grants OR trade OR investment OR "cost of living")';
const financialRelevance = /\b(financ(?:e|ial|ing)|inflation|savings?|budget(?:ing)?|bank(?:s|ing)?|interest rates?|cost of living|econom(?:y|ic)|tax(?:es|ation)?|treasury|bonds?|money market|pensions?|insurance|credit|loans?|business(?:es)?|enterprise(?:s)?|entrepreneurs?(?:hip)?|trade|commerce|manufacturing|investment(?:s)?|funding|grants?|scholarships?|apprenticeships?|internships?|youth employment|incubators?)\b/i;
const promotions = /\b(guaranteed (?:profit|income|returns?)|get rich|double your money|trading signals?|forex signals?|binary options?|pump and dump|casino|betting|gambling|jackpot)\b/i;
const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));

/** Editions change at 06:00 Africa/Nairobi (03:00 UTC, no DST). */
export function radarEdition(nowMs: number): string {
  return new Date(nowMs - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function selectDailyItems(articles: unknown, nowMs: number) {
  if (!Array.isArray(articles)) return [];
  const filtered = articles.slice(0, 100).filter(item => record(item) && typeof item.title === "string" && financialRelevance.test(item.title) && !promotions.test(item.title));
  const items = normalizeRadarItems(filtered, nowMs);
  // Prioritize genuinely financial news, while keeping other economic opportunities.
  const titleKeys = new Set<string>();
  return items.sort((a, b) => Number(b.topic === "Money") - Number(a.topic === "Money") || b.indexedAt.localeCompare(a.indexedAt)).filter(item => {
    const key = item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (titleKeys.has(key)) return false;
    titleKeys.add(key); return true;
  }).slice(0, 20);
}

/** Read the stored shared snapshot, not a new upstream request. */
export function dailyFeedForReader(value: unknown, edition: string, nowMs: number): RadarFeed | null {
  const feed = parseRadarFeed(value);
  if (!feed || !feed.items.length || !Number.isFinite(nowMs)) return null;
  const fetchedMs = Date.parse(feed.fetchedAt);
  if (fetchedMs > nowMs + 60_000 || nowMs - fetchedMs >= RADAR_MAX_EDITION_AGE_MS || radarEdition(fetchedMs) !== edition || edition > radarEdition(nowMs)) return null;
  return { ...feed, stale: feed.stale || edition !== radarEdition(nowMs) };
}

async function boundedText(response: Response): Promise<string> {
  if (!response.body || Number(response.headers.get("content-length")) > RADAR_MAX_BYTES) throw new Error("Feed too large");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > RADAR_MAX_BYTES) throw new Error("Feed too large");
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally { await reader.cancel().catch(() => undefined); }
}

/** Fixed query, bounded response, no user data or arbitrary URLs. Empty results never replace a good edition. */
export async function retrieveDailyRadar(fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<RadarFeed> {
  const endpoint = new URL(RADAR_FEED_SOURCE.url);
  endpoint.search = new URLSearchParams({ query: RADAR_DAILY_QUERY, mode: "artlist", format: "json", maxrecords: "100", timespan: "7d", sort: "DateDesc" }).toString();
  const response = await fetcher(endpoint, { redirect: "error", signal: AbortSignal.timeout(10000), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("News index unavailable");
  const payload: unknown = JSON.parse(await boundedText(response));
  if (!record(payload) || !Array.isArray(payload.articles)) throw new Error("Unrecognized news index response");
  const fetchedAt = now();
  const items = selectDailyItems(payload.articles, fetchedAt);
  if (!items.length) throw new Error("No eligible financial headlines");
  return { source: "gdelt-doc", items, fetchedAt: new Date(fetchedAt).toISOString(), stale: false };
}

/** Dedicated 256-bit hexadecimal token. No publishable key can authorize a refresh. */
export function validRadarRefreshSecret(expected: string | undefined, received: string | null): boolean {
  if (!expected || !received || !/^[a-f0-9]{64}$/i.test(expected) || !/^[a-f0-9]{64}$/i.test(received)) return false;
  let different = 0;
  for (let i = 0; i < 64; i++) different |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  return different === 0;
}
