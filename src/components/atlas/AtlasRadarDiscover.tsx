import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, BriefcaseBusiness, ChevronDown, Compass, Laptop, Palette, RefreshCw, Sparkles, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getRadarSignals } from "@/lib/atlas/radar";
import { financeLessons } from "@/lib/atlas/radarFinance";
import { parseRadarFeed, radarDiscussion, type RadarFeed, type RadarTopic } from "../../../supabase/functions/_shared/atlas/radarFeed.ts";
import { AtlasOpportunityPanel } from "./AtlasOpportunityPanel";

const filters = ["For you", "Money", "Business", "Opportunities", "Technology", "Creative"] as const;
type Filter = typeof filters[number];
const appearance = {
  Technology: { icon: Laptop, bg: "from-[#14344b] via-[#1f5465] to-[#142633]", ink: "#b8ebf9" },
  Business: { icon: BriefcaseBusiness, bg: "from-[#173d35] via-[#32715e] to-[#1d4039]", ink: "#c4f5de" },
  Money: { icon: Wallet, bg: "from-[#4a3520] via-[#93683b] to-[#413325]", ink: "#ffe2ad" },
  Opportunities: { icon: Compass, bg: "from-[#292e51] via-[#535b90] to-[#292b46]", ink: "#e0e4ff" },
  Creative: { icon: Palette, bg: "from-[#492d45] via-[#925e74] to-[#392b43]", ink: "#ffe0ed" },
} as const;
const liveEnabled = import.meta.env.VITE_ATLAS_RADAR_LIVE_ENABLED === "true";
function topicForBranch(branchId: string): RadarTopic {
  if (branchId === "personal-finance") return "Money";
  if (["graphic-design", "video-editing", "animation", "photography", "music-production", "blender-3d", "content-creation"].includes(branchId)) return "Creative";
  if (["entrepreneurship", "freelancing", "digital-marketing", "e-commerce"].includes(branchId)) return "Business";
  return "Technology";
}
const publisherNames: Record<string, string> = { "kenyanews.go.ke": "Kenya News Agency", "businessdailyafrica.com": "Business Daily", "nation.africa": "Nation", "standardmedia.co.ke": "The Standard", "the-star.co.ke": "The Star", "capitalfm.co.ke": "Capital FM", "citizen.digital": "Citizen Digital", "kbc.co.ke": "KBC" };
const actionClass = "inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-atlas-muted transition-colors hover:bg-atlas-surface hover:text-atlas-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent";
function dateLabel(date: string) { return new Date(date).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Nairobi" }); }
type Story = { id: string; kind: "news" | "lesson" | "signal"; topic: RadarTopic; title: string; source: string; metadata: string; description?: string; url: string; prompt?: string; example?: string; practice?: string; stale?: boolean };

// Deliberately editorial topic art, not an image of the reported event. Local SVG: no tracking pixels or third-party image requests.
function StoryArt({ topic, hero = false }: { topic: RadarTopic; hero?: boolean }) {
  const a = appearance[topic]; const Icon = a.icon;
  return <div aria-hidden="true" className={`relative isolate overflow-hidden bg-gradient-to-br ${a.bg} ${hero ? "aspect-[16/9] w-full rounded-2xl" : "h-[100px] w-[100px] shrink-0 rounded-xl sm:h-[112px] sm:w-[112px]"}`}>
    <svg className="absolute inset-0 h-full w-full opacity-70" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" fill="none">
      <circle cx="250" cy="18" r="105" stroke={a.ink} strokeOpacity=".23"/><circle cx="250" cy="18" r="75" stroke={a.ink} strokeOpacity=".2"/>
      <circle cx="56" cy="161" r="90" fill={a.ink} fillOpacity=".10"/>
      {topic === "Money" || topic === "Business" ? <g stroke={a.ink} strokeWidth="3" strokeLinecap="round"><path d="M22 147h276" opacity=".35"/><path d="M40 133l58-31 34 12 52-52 35 15 54-42" opacity=".7"/><path d="M251 35h22v22" opacity=".7"/><path d="M51 147v-25m45 25v-41m47 41V89m49 58V73m47 74V48" opacity=".16" strokeWidth="18"/></g> : topic === "Technology" ? <g stroke={a.ink} strokeWidth="1.5" opacity=".58"><path d="M0 52h70l32 32h49m169 40h-70l-30-30h-58M23 180v-33l45-45h41m191-102v34l-47 47h-40"/><circle cx="102" cy="84" r="4" fill={a.ink}/><circle cx="220" cy="94" r="4" fill={a.ink}/><circle cx="68" cy="102" r="4" fill={a.ink}/></g> : topic === "Creative" ? <g fill={a.ink}><circle cx="95" cy="85" r="48" fillOpacity=".2"/><rect x="156" y="37" width="92" height="92" rx="18" transform="rotate(22 202 83)" fillOpacity=".17"/><path d="M0 180l115-83 89 83" fillOpacity=".14"/></g> : <g stroke={a.ink} strokeWidth="1.5" opacity=".6"><path d="M18 162Q70 35 156 101T296 30" strokeDasharray="5 8"/><circle cx="156" cy="101" r="7" fill={a.ink}/><circle cx="296" cy="30" r="7" fill={a.ink}/></g>}
    </svg>
    <div className="absolute inset-0 grid place-items-center"><div className={`grid place-items-center rounded-2xl border border-white/20 bg-black/20 ${hero ? "h-[84px] w-[84px] sm:h-24 sm:w-24" : "h-11 w-11"}`}><Icon className={hero ? "h-10 w-10 sm:h-12 sm:w-12" : "h-6 w-6"} style={{ color: a.ink }} strokeWidth={1.5}/></div></div>
    {hero && <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-medium text-white/90">{topic} · Illustration</span>}
  </div>;
}

function StoryCard({ story, hero, onPrompt }: { story: Story; hero: boolean; onPrompt: (prompt: string) => void }) {
  const tag = story.kind === "news" ? "News" : story.kind === "lesson" ? "Money essentials" : "Reviewed signal";
  return <article className="min-w-0 border-b border-atlas-border/70 pb-4 pt-4 first:pt-0" aria-label={story.title}>
    {hero && <a href={story.url} target="_blank" rel="noopener noreferrer" aria-label={`Open source: ${story.title}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"><StoryArt topic={story.topic} hero /></a>}
    <div className={`flex min-w-0 items-start gap-3 ${hero ? "mt-4" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] leading-4 text-atlas-muted"><span className="font-medium text-atlas-foreground">{story.source}</span><span aria-hidden="true">·</span><span>{tag}</span><span aria-hidden="true">·</span><span>{story.metadata}</span></div>
        <h3 className={`break-words font-semibold tracking-[-0.015em] text-atlas-foreground ${hero ? "text-[23px] leading-[1.25] sm:text-[27px]" : "text-[17px] leading-[1.35] sm:text-xl"}`}><a href={story.url} target="_blank" rel="noopener noreferrer" className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent">{story.title}</a></h3>
        {story.description && <p className={`mt-2 break-words text-sm leading-5 text-atlas-muted ${hero ? "" : "line-clamp-2"}`}>{story.description}</p>}
      </div>
      {!hero && <a href={story.url} target="_blank" rel="noopener noreferrer" aria-label={`Open source: ${story.title}`} className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"><StoryArt topic={story.topic}/></a>}
    </div>
    {story.example && <details className="mt-3 text-sm leading-6 text-atlas-muted"><summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 font-medium text-atlas-foreground"><ChevronDown className="h-4 w-4"/> Example and practice</summary><p className="mt-1">{story.example}</p><p className="mt-2"><strong>Try:</strong> {story.practice}</p></details>}
    {story.stale && <p className="mt-2 text-xs text-atlas-muted">Historical context; review the original source before acting.</p>}
    <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
      {story.prompt ? <button type="button" className={`${actionClass} text-atlas-foreground`} onClick={() => onPrompt(story.prompt!)}>{story.kind === "lesson" ? <BookOpen className="h-4 w-4"/> : <Sparkles className="h-4 w-4"/>}{story.kind === "lesson" ? "Learn with Atlas" : story.kind === "signal" ? "Explore with Atlas" : "Ask Atlas"}</button> : <span/>}
      <a href={story.url} target="_blank" rel="noopener noreferrer" className={actionClass}>Original source <ArrowUpRight className="h-3.5 w-3.5"/></a>
    </div>
  </article>;
}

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
  const headlines: Story[] = (feed?.items ?? []).filter(item => filter === "For you" || item.topic === filter).sort((a, b) => filter === "For you" ? Number(b.topic === "Money") - Number(a.topic === "Money") || Number(b.topic === selectedTopic) - Number(a.topic === selectedTopic) || b.indexedAt.localeCompare(a.indexedAt) : b.indexedAt.localeCompare(a.indexedAt)).map<Story>(item => ({ id: item.url, kind: "news", topic: item.topic, title: item.title, source: publisherNames[item.publisher] ?? item.publisher, metadata: `Indexed ${dateLabel(item.indexedAt)}${feed?.stale ? " · Cached" : ""}`, url: item.url, prompt: radarDiscussion(item) }));
  const money: Story[] = (filter === "For you" || filter === "Money" ? financeLessons : []).map<Story>((lesson): Story => ({ id: lesson.id, kind: "lesson", topic: "Money", title: lesson.title, source: "Atlas", metadata: lesson.topic, description: lesson.description, url: lesson.source, example: lesson.example, practice: lesson.action, prompt: `Teach me ${lesson.title.toLowerCase()} using fictional Kenyan shilling examples. Explain the concept, common mistakes, and one no-cost practice activity. Keep it educational, not personalized investment advice.` }));
  const signals: Story[] = getRadarSignals({ branchId, device: "neither", minutes: 30, internet: false, readiness: "learning" }, Date.now(), true).filter(() => filter === "For you" || filter === "Opportunities" || filter === "Business").map<Story>(signal => ({ id: signal.id, kind: "signal", topic: "Opportunities", title: signal.title, source: signal.publisher, metadata: `${signal.period}${signal.stale ? " · Review due" : ""}`, description: signal.evidence, stale: signal.stale, url: signal.url, prompt: signal.stale ? undefined : `Help me evaluate this reviewed historical signal: ${signal.title}, ${signal.publisher}, ${signal.period}. Source: ${signal.url}. Do not claim to have read the full article or assume demand. Suggest a realistic no-cost experiment for my path and how to verify the assumptions.` }));
  // A single stream, with news first when available and educational cards interspersed.
  const stories: Story[] = [];
  if (filter === "For you") {
    const other = money.flatMap((lesson, i) => signals[i] ? [lesson, signals[i]] : [lesson]);
    other.push(...signals.slice(money.length));
    for (let i = 0; i < Math.max(headlines.length, other.length * 2); i++) {
      if (headlines[i]) stories.push(headlines[i]);
      if (i % 2 === 0 && other[i / 2]) stories.push(other[i / 2]);
    }
  } else stories.push(...headlines, ...money, ...signals);
  const feedStatus = !liveEnabled ? "Daily headlines off · Learning & reviewed stories" : loading && !feed ? "Loading the daily edition…" : failed ? "No recent edition available · Learning & reviewed stories" : feed ? (feed.stale ? `Previous edition · ${dateLabel(feed.fetchedAt)}` : `Daily edition · ${dateLabel(feed.fetchedAt)}`) : "No daily edition yet";
  return <div className="mx-auto w-full min-w-0 max-w-[680px] pb-10">
    <header className="sticky top-0 z-10 -mx-4 border-b border-atlas-border/70 bg-atlas-background px-4 pb-2 pt-3 sm:mx-0 sm:px-0">
      <div className="flex items-center justify-between gap-3 pb-3">
        <div><p className="text-[11px] font-medium text-atlas-muted">{new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Nairobi" })} · Kenya</p><h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-atlas-foreground">Discover</h1></div>
        {liveEnabled && <button type="button" aria-label="Reload stored edition" title="Reload stored edition" className={actionClass} disabled={loading} onClick={() => { if (Date.now() - lastClick.current < 15_000) return; lastClick.current = Date.now(); setRefresh(v => v + 1); }}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}/></button>}
      </div>
      <nav aria-label="Radar topics" className="atlas-scrollbar flex gap-2 overflow-x-auto pb-1">
        {filters.map(topic => <button type="button" key={topic} aria-pressed={filter === topic} onClick={() => setFilter(topic)} className={`min-h-10 shrink-0 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent ${filter === topic ? "bg-atlas-accent text-atlas-button-foreground" : "bg-atlas-surface text-atlas-muted hover:text-atlas-foreground"}`}>{topic}</button>)}
      </nav>
    </header>
    <p role="status" className="py-3 text-[11px] leading-4 text-atlas-muted">{feedStatus}</p>
    <section aria-label="Discover stories" className="min-w-0">
      {stories.map((story, i) => <StoryCard key={`${story.kind}:${story.id}`} story={story} hero={i === 0 || i % 6 === 0} onPrompt={onPrompt}/>)}
      {stories.length === 0 && <div className="py-12 text-center"><Compass className="mx-auto mb-3 h-8 w-8 text-atlas-muted"/><h2 className="font-semibold text-atlas-foreground">Nothing to discover in this topic yet</h2><p className="mt-2 text-sm text-atlas-muted">Browse your personalized feed for available stories.</p><button className={`${actionClass} mt-3`} type="button" onClick={() => setFilter("For you")}>Back to For you</button></div>}
    </section>
    <details className="mt-5 rounded-xl border border-atlas-border px-3 py-2"><summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-sm font-medium text-atlas-foreground">Plan a practical experiment <ChevronDown className="h-4 w-4"/></summary><AtlasOpportunityPanel branchId={branchId} embedded /></details>
    <details className="mt-3 text-xs leading-5 text-atlas-muted"><summary className="cursor-pointer py-2">About this feed and sources</summary><p>News uses headline metadata from <a href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer" className="underline">The GDELT Project</a>. Indexed dates are observation dates, not publication dates. Headlines are not independently verified and illustrations are not event photos. Reviewed signals are historical context. One shared financial and economic news edition is scheduled daily from 6 AM Kenya time. Reloading reads the stored edition, not the upstream news API. If today’s retrieval fails, a recent previous edition may appear with a clear label. No learner details are sent to publishers.</p><p className="mt-2">Money lessons are educational, not investment recommendations or income guarantees. If under 18, involve a trusted adult before financial commitments or opening accounts. Atlas buttons prepare drafts; sending them uses existing mentorship credits. No automatic purchases or applications.</p></details>
  </div>;
}
