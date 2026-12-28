import { resolveAtlasEntitlements, type AtlasSubscriptionRecord } from "../_shared/atlas/entitlements.ts";

export function authorized(sub: AtlasSubscriptionRecord | null, founder: unknown, beta: unknown, generation: unknown, eligible: boolean, now = new Date()) {
  return eligible && generation === true && resolveAtlasEntitlements(sub, now, founder, beta).tier === "elite";
}

export const services = {
  design: ["Graphic design", "a branded social graphic", /menu|events?|campaign|launch|poster|brand/i],
  web: ["Web development", "a mobile landing page mockup", /bookings?|order|contact|reservations?|shop|delivery/i],
  content: ["Content creation", "a short video storyboard", /event|story|experience|tour|catering|class/i],
} as const;

export type Prospect = { name: string; url: string; detail: string; contact?: string };
const starter: Prospect[] = [
  { name: "The Talisman", url: "https://www.thetalismanrestaurant.com/", detail: "This Karen restaurant lists menus, art and events, and table reservations.", contact: "reservations@thetalismanrestaurant.com" },
  { name: "Java House", url: "https://javahouseafrica.com/", detail: "The website lists different menus for Express locations including Nairobi Hospital." },
  { name: "Artcaffé", url: "https://artcaffe.co.ke/", detail: "The brand promotes catering and events including wine tastings in Nairobi." },
  { name: "Tamarind Group", url: "https://www.tamarind.co.ke/", detail: "The group showcases Nairobi restaurants including Carnivore and advertises events.", contact: "tamarind@tamarind.co.ke" },
];

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}
export function safeSite(value: unknown) {
  try {
    const u = new URL(String(value));
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".") || u.port || u.href.length > 500) return "";
    u.hash = "";
    return u.href;
  } catch { return ""; }
}
export function fromSearch(data: { web?: { results?: { title?: string; url?: string; description?: string }[] } }) {
  const seen = new Set<string>();
  const found: Prospect[] = [];
  for (const item of data.web?.results ?? []) {
    const url = safeSite(item.url);
    const name = clean(item.title, 100);
    const detail = clean(item.description, 300);
    if (!name || !url || !detail) continue;
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (seen.has(host)) continue;
    seen.add(host);
    const contact = detail.match(/\b(?:info|sales|hello|contact|office|marketing|bookings|reservations)@[a-z0-9.-]+\.[a-z]{2,}\b/i)?.[0];
    found.push({ name, url, detail, contact });
  }
  return found.slice(0, 20);
}
export function validate(input: Record<string, unknown>) {
  const city = clean(input.city, 60);
  const sector = clean(input.sector, 60);
  const service = input.service;
  const valid = /^[\p{L}\p{N} &'.-]{2,60}$/u;
  if (!valid.test(city) || !valid.test(sector) || typeof service !== "string" || !Object.hasOwn(services, service)) return null;
  const manual = input.manual as Partial<Prospect> | undefined;
  const entry = manual ? { name: clean(manual.name, 100), detail: clean(manual.detail, 300), url: safeSite(manual.url) } : null;
  if (entry && (!entry.name || !entry.detail || !entry.url)) return null;
  return { city, sector, service: service as keyof typeof services, entry };
}
export async function discover(q: NonNullable<ReturnType<typeof validate>>, search?: (query: string) => Promise<Prospect[]>) {
  const [service, sample, pattern] = services[q.service];
  const isStarter = /^nairobi( kenya)?$/i.test(q.city) && /^restaurants?$/i.test(q.sector);
  let mode = q.entry ? "manual" : search ? "live" : "directory";
  let rows = q.entry ? [q.entry] : isStarter ? starter : [];
  if (!q.entry && search) {
    try {
      const hits = await search(q.sector + " in " + q.city + " Kenya official website contact");
      if (hits.length) rows = hits;
      else mode = "empty";
    } catch { mode = "unavailable"; }
  }
  const results = rows.map(row => {
    const signal = row.detail.match(pattern)?.[0];
    const subject = signal ? "your " + signal.toLowerCase() : "your services";
    const pitch = "Hello " + row.name + " team, I’m exploring " + service.toLowerCase() +
      " projects in " + q.city + ". I’d like to create " + sample + " highlighting " + subject +
      ". Would you be open to seeing a first concept?";
    const reason = signal ? 'Check the reference to “' + signal + '” for a possible ' + service.toLowerCase() + ' project.' : 'Review the official site for a specific use case first.';
    return { ...row, reason, pitch, priority: (signal ? 2 : 0) + ("contact" in row && row.contact ? 1 : 0),
      sample, service };
  }).sort((a,b) => b.priority - a.priority);
  return { mode, results };
}
