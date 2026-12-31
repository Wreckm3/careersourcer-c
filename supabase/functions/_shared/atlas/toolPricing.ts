// Public vendor pages only. No learner text, filenames, credentials or user URLs leave Atlas.
const sources: [RegExp, string[]][] = [
  [/animat|video|motion|film|pika|runway/i, ["runway.com/pricing", "pika.art/pricing", "www.descript.com/pricing"]],
  [/audio|voice|music|podcast|elevenlabs|descript/i, ["elevenlabs.io/pricing", "www.descript.com/pricing"]],
  [/3d|mesh|game asset/i, ["www.meshy.ai/pricing"]],
  [/code|coding|programming|website|software|\bapp\b|copilot|lovable/i, ["github.com/features/copilot/plans", "lovable.dev/pricing"]],
  [/design|photo|poster|image|logo|graphic|canva/i, ["www.canva.com/pricing/", "www.adobe.com/express/pricing"]],
  [/business|automat|marketing|zapier/i, ["zapier.com/pricing", "www.notion.com/pricing"]],
  [/study|research|writing|notion|chatgpt/i, ["www.notion.com/pricing", "chatgpt.com/pricing/"]],
];

export function pricingPages(messages: {role: string; content: string}[]) {
  const last = messages.at(-1);
  if (last?.role !== "user" || /approach: manual|no ai|without ai|manually/i.test(last.content)
    || !/approach:|budget:|pricing|prices?|cheapest|alternatives?|ai tools?|compare tools|subscriptions?|credits?|how much|free only/i.test(last.content)) return [];
  for (const message of messages.slice(-6).reverse()) {
    if (message.role !== "user") continue;
    const match = sources.find(([pattern]) => pattern.test(message.content));
    if (match) return match[1].map(host => "https://" + host);
  }
  return [];
}

async function sample(url: string, request: typeof fetch) {
  try {
    const response = await request(url, { redirect: "error", signal: AbortSignal.timeout(2500) });
    const reader = response.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let html = "";
    try {
      if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return null;
      while (html.length < 384000) {
        const {done, value} = await reader.read();
        if (done) break;
        html += decoder.decode(value, {stream: true});
      }
    } finally {
      await reader.cancel();
    }
    const visible = html.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi, " ")
      .replace(/<[^>]*>/g, " ").replace(/&nbsp;|\s+/g, " ");
    const pos = visible.search(/\$\s*\d|\d+\s*(?:USD|credits)\b/i);
    return pos < 0 ? null : {url, excerpt:visible.slice(Math.max(0, pos - 65), pos + 360)};
  } catch {
    return null;
  }
}

// Only cache fixed public URLs. Never store learner messages or failed checks.
const publicPrices = new Map<string, {at: number; data: {url:string; excerpt:string}}>();
async function cachedSample(url: string, request: typeof fetch) {
  if (request !== fetch) return sample(url, request);
  const now = Date.now();
  const hit = publicPrices.get(url);
  if (hit && now - hit.at < 900000 && Math.floor(hit.at / 86400000) === Math.floor(now / 86400000)) return hit.data;
  const data = await sample(url, request);
  if (data) publicPrices.set(url, {at:now, data});
  return data;
}

export async function priceEvidence(allowed: boolean, messages: {role:string; content:string}[], request = fetch) {
  if (!allowed) return "";
  const urls = pricingPages(messages);
  if (!urls.length) return "";
  const results = await Promise.all(urls.map(url => cachedSample(url, request)));
  return JSON.stringify({date:new Date().toISOString().slice(0,10), sources:urls.map((url,i) => results[i] ?? {url, unavailable:true})});
}
