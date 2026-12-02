import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, BriefcaseBusiness, ChevronDown, Compass, Laptop, Palette, RefreshCw, Sparkles, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getRadarSignals } from "@/lib/atlas/radar";
import { financeLessons } from "@/lib/atlas/radarFinance";
import { parseRadarFeed, radarDiscussion, type RadarFeed, type RadarTopic } from "../../../supabase/functions/_shared/atlas/radarFeed.ts";
import { AtlasOpportunityPanel } from "./AtlasOpportunityPanel";

const filters = ["For you", "Technology", "Business", "Money", "Opportunities", "Creative"] as const;
type Filter = typeof filters[number];
const appearance = {
  Technology: { icon: Laptop, color: "text-sky-300", bg: "from-sky-950 to-slate-900" },
  Business: { icon: BriefcaseBusiness, color: "text-emerald-300", bg: "from-emerald-950 to-slate-900" },
  Money: { icon: Wallet, color: "text-amber-300", bg: "from-amber-950 to-slate-900" },
  Opportunities: { icon: Compass, color: "text-violet-300", bg: "from-violet-950 to-slate-900" },
  Creative: { icon: Palette, color: "text-pink-300", bg: "from-pink-950 to-slate-900" },
} as const;
const liveEnabled = import.meta.env.VITE_ATLAS_RADAR_LIVE_ENABLED === "true";
function topicForBranch(branchId: string): RadarTopic {
  if (branchId === "personal-finance") return "Money";
  if (["graphic-design", "video-editing", "animation", "photography", "music-production", "blender-3d", "content-creation"].includes(branchId)) return "Creative";
  if (["entrepreneurship", "freelancing", "digital-marketing", "e-commerce"].includes(branchId)) return "Business";
  return "Technology";
}
const actionClass = "inline-flex items-center gap-2 rounded-full border border-atlas-border px-3 py-2 text-xs font-medium text-atlas-foreground hover:bg-atlas-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent";
function dateLabel(date: string) { return new Date(date).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" }); }

export function AtlasRadarDiscover({ branchId, onPrompt }: { branchId: string; onPrompt: (prompt: string) => void }) {
  const [filter, setFilter] = useState<Filter>("For you");
  const [feed, setFeed] = useState<RadarFeed | null>(null);
  const [loading, setLoading] = useState(liveEnabled);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const lastClick = useRef(0);
  useEffect(() => {
    if (!liveEnabled) return;
    let active = true;
    setLoading(true); setFailed(false);
    void supabase.functions.invoke("atlas-radar-feed", { body: {} }).then(({ data, error }) => {
      if (!active) return;
      const parsed = error ? null : parseRadarFeed(data);
      if (parsed) setFeed(parsed); else { setFeed(null); setFailed(true); }
    }).catch(() => { if (active) { setFeed(null); setFailed(true); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);
  const selectedTopic = topicForBranch(branchId);
  const headlines = (feed?.items ?? []).filter(item => filter === "For you" || item.topic === filter).sort((a, b) => filter === "For you" ? Number(b.topic === selectedTopic) - Number(a.topic === selectedTopic) || b.indexedAt.localeCompare(a.indexedAt) : b.indexedAt.localeCompare(a.indexedAt));
  const signals = getRadarSignals({ branchId, device: "neither", minutes: 30, internet: false, readiness: "learning" }, Date.now(), true);
  const shownSignals = signals.filter(s => filter === "For you" || filter === "Opportunities" || filter === "Business");
  const showFinance = filter === "For you" || filter === "Money";
  return <div className="min-w-0 space-y-6">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-atlas-foreground">Discover</h2><p className="mt-1 text-xs text-atlas-muted">Kenya-first news signals, skills and money concepts.</p></div>
      {liveEnabled && <button type="button" className={actionClass} disabled={loading} onClick={() => { if (Date.now() - lastClick.current < 15_000) return; lastClick.current = Date.now(); setRefresh(v => v + 1); }}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</button>}
    </div>
    <div className="atlas-scrollbar flex gap-2 overflow-x-auto pb-2" aria-label="Radar topics">
      {filters.map(topic => <button type="button" key={topic} aria-pressed={filter === topic} onClick={() => setFilter(topic)} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent ${filter === topic ? "border-atlas-accent bg-atlas-surface text-atlas-foreground" : "border-atlas-border text-atlas-muted hover:bg-atlas-surface"}`}>{topic}</button>)}
    </div>
    <section className="space-y-3" aria-label="News headlines">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-semibold text-atlas-foreground">From the web</h3>{feed && <p className="text-xs text-atlas-muted">{feed.stale ? "Cached · " : "Fetched · "}{new Date(feed.fetchedAt).toLocaleString("en-KE", {timeZone: "Africa/Nairobi"})}</p>}</div>
      {!liveEnabled ? <p className="rounded-xl border border-atlas-border p-4 text-sm text-atlas-muted">Live news feed is not enabled yet. Explore the learning cards and reviewed signals below.</p> : loading && !feed ? <p role="status" className="text-sm text-atlas-muted">Checking the news feed…</p> : failed ? <p role="status" className="rounded-xl border border-atlas-border p-4 text-sm text-atlas-muted">The news feed could not be reached or access was denied. No live headlines are being shown.</p> : <>
        <p className="text-xs leading-5 text-atlas-muted">News headlines only, not full articles or independently verified claims. The feed checks for updates on request, with a 15-minute per-instance cache. No AI credits used for browsing. Data: <a href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer" className="underline">The GDELT Project</a>.</p>
        {headlines.length === 0 && <p className="rounded-xl border border-atlas-border p-4 text-sm text-atlas-muted">No recent matching headlines. Choose another topic or revisit later.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {headlines.map(item => { const a = appearance[item.topic]; const Icon = a.icon; return <article key={item.url} className="min-w-0 overflow-hidden rounded-2xl border border-atlas-border bg-atlas-surface/50">
            <div className={`flex min-h-24 items-center justify-between gap-3 bg-gradient-to-br ${a.bg} p-4 text-white`}><div><p className="text-xs font-semibold uppercase tracking-wider text-white/80">{item.topic}</p><p className="mt-2 text-xs text-white/70">{item.publisher}</p></div><Icon aria-hidden="true" className={`h-12 w-12 shrink-0 ${a.color}`} /></div>
            <div className="space-y-3 p-4"><p className="text-xs text-atlas-muted">Indexed {dateLabel(item.indexedAt)}</p><h4 className="break-words text-base font-semibold leading-snug text-atlas-foreground">{item.title}</h4><div className="flex flex-wrap gap-2"><a className={actionClass} href={item.url} target="_blank" rel="noopener noreferrer">Original source <ArrowUpRight className="h-3.5 w-3.5" /></a><button className={actionClass} type="button" onClick={() => onPrompt(radarDiscussion(item))}><Sparkles className="h-3.5 w-3.5"/> Discuss with Atlas</button></div></div>
          </article>; })}
        </div>
      </>}
    </section>
    {showFinance && <section className="space-y-3" aria-label="Financial literacy"><div><h3 className="text-lg font-semibold text-atlas-foreground">Money school</h3><p className="text-xs text-atlas-muted">Learn how money works before making commitments.</p></div><div className="grid gap-3 sm:grid-cols-2">{financeLessons.map(lesson => <article key={lesson.id} className="min-w-0 space-y-3 rounded-2xl border border-atlas-border p-4"><div className="flex items-start gap-3"><div className="rounded-xl bg-amber-500/10 p-3 text-amber-500"><Wallet className="h-6 w-6" /></div><div><p className="text-xs text-atlas-muted">{lesson.topic} · Mini lesson</p><h4 className="mt-1 font-semibold text-atlas-foreground">{lesson.title}</h4></div></div><p className="text-sm leading-6 text-atlas-muted">{lesson.description}</p><details className="rounded-xl border border-atlas-border p-3 text-sm text-atlas-muted"><summary className="cursor-pointer font-medium text-atlas-foreground">Example and practice</summary><p className="mt-2">{lesson.example}</p><p className="mt-2"><strong>Try:</strong> {lesson.action}</p></details><a href={lesson.source} target="_blank" rel="noopener noreferrer" className="block break-words text-xs underline text-atlas-accent">Learn more: {lesson.sourceName} ↗</a><button type="button" className={actionClass} onClick={() => onPrompt(`Teach me ${lesson.title.toLowerCase()} using fictional Kenyan shilling examples. Explain the concept, common mistakes, and one no-cost practice activity. Keep it educational, not personalized investment advice.`)}><BookOpen className="h-4 w-4"/> Learn with Atlas</button></article>)}</div><p className="text-xs leading-5 text-atlas-muted">Educational examples only. No investment recommendations or income guarantees. If under 18, involve a trusted adult before financial commitments or account opening.</p></section>}
    {shownSignals.length > 0 && <section className="space-y-3" aria-label="Reviewed opportunity signals"><h3 className="text-lg font-semibold text-atlas-foreground">Opportunity signals</h3><p className="text-xs text-atlas-muted">Manually reviewed historical context, separate from publisher headlines.</p><div className="grid gap-3 sm:grid-cols-2">{shownSignals.map(signal => <article key={signal.id} className="min-w-0 space-y-3 rounded-2xl border border-atlas-border p-4"><p className="text-xs font-medium uppercase tracking-wide text-atlas-muted">{signal.sector} · {signal.stale ? "Review due" : "Reviewed signal"}</p><h4 className="font-semibold text-atlas-foreground">{signal.title}</h4><p className="text-xs text-atlas-muted">{signal.publisher} · {signal.period}</p><p className="text-sm leading-6 text-atlas-muted">{signal.evidence}</p>{!signal.stale && <p className="text-sm text-atlas-muted"><strong>Possible effect:</strong> {signal.possibleEffect}</p>}<div className="flex flex-wrap gap-2"><a className={actionClass} href={signal.url} target="_blank" rel="noopener noreferrer">Original source <ArrowUpRight className="h-3.5 w-3.5"/></a>{!signal.stale && <button className={actionClass} type="button" onClick={() => onPrompt(`Help me evaluate this reviewed historical signal: ${signal.title}, ${signal.publisher}, ${signal.period}. Source: ${signal.url}. Do not claim to have read the full article or assume demand. Suggest a realistic no-cost experiment for my path and how to verify the assumptions.`)}><Compass className="h-4 w-4"/> Explore with Atlas</button>}</div></article>)}</div></section>}
    <details className="rounded-2xl border border-atlas-border p-4"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-atlas-foreground"><span>Plan a practical experiment</span><ChevronDown className="h-4 w-4"/></summary><AtlasOpportunityPanel branchId={branchId} embedded /></details>
    <p className="text-xs leading-5 text-atlas-muted">Feed refreshes do not send learner details to publishers. Discussion buttons prepare a draft in Atlas; sending uses the existing mentorship credits. No automatic purchases or applications.</p>
  </div>;
}
