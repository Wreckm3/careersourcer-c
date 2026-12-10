import { CAREER_CATALOG } from "./careerCatalog.ts";

// These records describe lesson exposure, not verified competency. The existing
// branch/revision-scoped trusted assessment workflow remains authoritative.
export type BranchPlan = { branch_id: string; revision: number; roadmap_title?: string | null };
export type EvidenceRef = { branch_id: string; roadmap_revision: number; item_id: string };
const safeText = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
export const careerBranchIds = CAREER_CATALOG.map(branch => branch.id);

export function summarizeCareerProgress(selectedPath: string | null, completedIds: readonly string[], plans: readonly BranchPlan[] | null, evidence: readonly EvidenceRef[] | null, compact = false) {
  const completed = new Set(completedIds);
  const known = new Set(CAREER_CATALOG.flatMap(branch => branch.lessons.map(lesson => lesson.id)));
  const rows = CAREER_CATALOG.flatMap(branch => {
    const done = branch.lessons.filter(lesson => completed.has(lesson.id));
    const count = done.length;
    const plan = plans?.find(row => row.branch_id === branch.id);
    if (!count && !plan && selectedPath !== branch.id) return [];
    const submitted = evidence && plan ? new Set(evidence.filter(row => row.branch_id === branch.id && row.roadmap_revision === plan.revision).map(row => row.item_id)).size : null;
    return [{ branch: branch.id, completedSessions: count, totalSessions: branch.lessons.length,
      ...(!compact && count > 0 && { sampleCompletedTopics: done.slice(-2).map(lesson => safeText(lesson.title, 48)) }),
      ...(plan && { plan: compact ? Boolean(plan.roadmap_title) : safeText(plan.roadmap_title, 48) || null, revision: plan.revision }),
      ...(submitted !== null && { recentSubmittedItems: submitted }) }];
  });
  return {
    activeBranch: careerBranchIds.includes(selectedPath ?? "") ? selectedPath : null,
    branches: rows,
    unmappedCompletedIds: [...completed].filter(id => !known.has(id)).length,
    plansAvailable: plans !== null,
    evidenceAvailable: evidence !== null,
    // The query is intentionally bounded. Never interpret absence as no work.
    evidenceWindow: "up to 60 recent submissions; not mastery or exhaustive counts",
    completionMeaning: "recorded session completion only; not a demonstrated skill",
  };
}

type ToolHint = { name: string; branches: string[]; keywords: string[]; use: string; check: string; source: string };
// Curated capability examples, reviewed 2026-12-10 against official product
// pages. No assumptions about prices, availability, age terms or commercial rights.
export const CAREER_TOOLS: readonly ToolHint[] = [
  { name: "Tripo AI", branches: ["game-development", "blender-3d", "animation"], keywords: ["tripo", "3d", "character", "modeling", "modelling", "mesh", "game", "unity", "unreal"], use: "Draft a 3D prototype asset from a reference, then import and refine it.", check: "Inspect topology, scale, UVs, rigging, performance and asset rights.", source: "https://www.tripo3d.ai/product-doc/studio/support/faq" },
  { name: "Meshy", branches: ["game-development", "blender-3d", "animation"], keywords: ["meshy", "3d", "character", "modeling", "modelling", "mesh", "game", "unity", "unreal"], use: "Generate a draft 3D asset; compare against a simple manual or existing asset.", check: "Test export, topology, texture quality, rig and commercial license.", source: "https://docs.meshy.ai/en" },
  { name: "Lovable", branches: ["web-development", "app-development", "e-commerce", "entrepreneurship", "freelancing"], keywords: ["lovable", "website", "web", "landing page", "web app", "dashboard", "client site"], use: "Prototype a web app from a scoped brief and refine its generated code.", check: "Test mobile layout, accessibility, auth, data permissions, payments and maintenance; not a native app guarantee.", source: "https://lovable.dev/build/web-app-builder" },
  { name: "Cursor", branches: ["web-development", "app-development", "game-development", "cybersecurity"], keywords: ["cursor", "coding", "debug", "code", "c#", "javascript", "python", "programming"], use: "Use AI-assisted coding to explain, draft and debug small changes.", check: "Review diffs and run tests; keep secrets out of prompts and restrict security work to authorized systems.", source: "https://cursor.com/product" },
  { name: "n8n", branches: ["ai-automation", "freelancing", "entrepreneurship", "digital-marketing", "e-commerce", "personal-finance"], keywords: ["n8n", "automation", "workflow", "invoice", "repetitive", "leads"], use: "Prototype a repetitive workflow with fictional data before integrating real accounts.", check: "Check access permissions, failure handling, hosting/API costs and human approval for consequential actions.", source: "https://n8n.io/workflows/categories/ai" },
  { name: "Canva Magic Studio", branches: ["graphic-design", "digital-marketing", "content-creation", "freelancing", "e-commerce", "photography"], keywords: ["canva", "poster", "graphic", "marketing", "social", "branding", "design"], use: "Draft visual concepts or marketing variants and refine manually.", check: "Check typography, originality, accessibility, usage rights and client approval.", source: "https://www.canva.com/newsroom/news/magic-studio/" },
  { name: "Figma AI", branches: ["ui-ux-design", "web-development", "app-development", "graphic-design"], keywords: ["figma", "ui", "ux", "wireframe", "prototype", "interface"], use: "Explore interface concepts and refine them against user needs.", check: "Validate accessibility and usability with a consenting tester; check plan access.", source: "https://help.figma.com/hc/en-us/articles/23870272542231-Get-started-with-Figma-AI" },
  { name: "Adobe Firefly", branches: ["graphic-design", "photography", "animation", "content-creation"], keywords: ["firefly", "photo", "image", "illustration", "concept art"], use: "Explore original visual concepts or assist image edits.", check: "Check commercial terms for the chosen model, rights to inputs, accuracy and consent.", source: "https://www.adobe.com/sensei/generative-ai/firefly.html" },
  { name: "CapCut", branches: ["video-editing", "content-creation", "animation", "digital-marketing"], keywords: ["capcut", "video", "caption", "editing", "clip"], use: "Accelerate captions and rough video edits; polish the result yourself.", check: "Review timing, caption accuracy, music/media rights and export limits.", source: "https://www.capcut.com/features/ai-video-editing-tools-guide" },
  { name: "ElevenLabs", branches: ["content-creation", "video-editing", "animation", "game-development", "music-production"], keywords: ["elevenlabs", "voiceover", "voice over", "dialogue", "narration", "speech"], use: "Prototype narration or dialogue with permitted voices.", check: "Get consent for voice use and check commercial rights, plan limits and audio quality.", source: "https://elevenlabs.io/docs/overview/capabilities/text-to-speech" },
];

function normalizedQuery(value: string) {
  return value.toLowerCase().replace(/\bweb\s+sites?\b/g, "website")
    .replace(/\b(websites|games|characters|models|assets|apps|videos|workflows|invoices|posters|interfaces|prototypes|clients|photos|images|captions|templates|pages|tools|leads|meshes)\b/g,
      word => word === "meshes" ? "mesh" : word.slice(0, -1))
    .replace(/[^a-z0-9+#]+/g, " ").trim();
}
function phraseMatch(text: string, term: string) {
  return (` ${normalizedQuery(text)} `).includes(` ${normalizedQuery(term)} `);
}

// Match the current request, not the learner's historically strongest branch.
// Multiple matches stay ambiguous; the mentor may combine them.
const TASK_DOMAINS: readonly [string, RegExp][] = [
  ["web-development", /\b(website|landing page|web development|web app|client site|brochure site)\b/],
  ["game-development", /\b(game|unity|unreal|godot|game dev)\b/],
  ["blender-3d", /\b(blender|3d model|3d asset|3d character|mesh|modeling|modelling)\b/],
  ["app-development", /\b(mobile app|native app|app development|flutter)\b/],
  ["ai-automation", /\b(automation|automate|n8n|repetitive task|automated workflow)\b/],
  ["ui-ux-design", /\b(ui|ux|wireframe|figma|interface design)\b/],
  ["cybersecurity", /\b(cybersecurity|security audit|penetration testing)\b/],
  ["graphic-design", /\b(graphic design|poster|logo|branding)\b/],
  ["video-editing", /\b(video editing|edit video|caption|capcut)\b/],
  ["content-creation", /\b(content creation|content creator|short video|social media content)\b/],
  ["animation", /\b(animation|animate|animated character)\b/],
  ["photography", /\b(photography|photo editing|product photo)\b/],
  ["music-production", /\b(music production|audio production|voiceover|voice over|narration)\b/],
  ["digital-marketing", /\b(digital marketing|marketing campaign|lead generation)\b/],
  ["e-commerce", /\b(e commerce|ecommerce|online store|product listing)\b/],
  ["entrepreneurship", /\b(entrepreneurship|business idea|business plan|startup)\b/],
  ["personal-finance", /\b(personal finance|budgeting|expense tracker)\b/],
  ["freelancing", /\b(freelancing|freelance)\b/],
];
function requestedDomains(text: string) {
  const query = normalizedQuery(text.slice(0, 3200));
  return TASK_DOMAINS.filter(([, pattern]) => pattern.test(query)).map(([domain]) => domain);
}
function workflowIntent(text: string) {
  const query = normalizedQuery(text.slice(0, 3200));
  if (/\b(without ai|no ai|avoid ai|don t use ai|do not use ai|manual only|by hand only|no tool recommendations|don t recommend tool|do not recommend tool)\b/.test(query)) return "manual";
  if (/\b(ai|artificial intelligence|generative|ai assisted|ai powered)\b/.test(query) && /\b(build|develop|create|make|sell|generate|accelerate|automate|use|tool|workflow|recommend|help|model|edit|design|production|leverage)\b/.test(query)) return "explicit_ai";
  if (/\b(build|develop|create|make|sell|generate|accelerate|automate|workflow|prototype|ship|deliver|launch|earn|monetize|monetise|save time|faster|shortcut|tool)\b/.test(query)) return "production";
  return "ordinary";
}

export function chooseCareerTools(level: string, selectedPath: string | null, text: string) {
  if (level !== "pro") return [];
  const query = text.slice(0, 3200);
  const intent = workflowIntent(query);
  if (intent === "manual") return [];
  const domains = requestedDomains(query);
  const ranked = CAREER_TOOLS.map(tool => {
    const matches = tool.keywords.filter(word => phraseMatch(query, word)).length;
    const named = phraseMatch(query, tool.name);
    const domain = domains.some(branch => tool.branches.includes(branch));
    const active = selectedPath !== null && tool.branches.includes(selectedPath);
    const fallback = domains.length === 0 && intent !== "ordinary" && active;
    return { tool, score: (named ? 100 : 0) + matches * 10 + (domain ? 4 : 0) + (active ? 1 : 0), relevant: named || matches > 0 || (domain && intent !== "ordinary") || fallback };
  }).filter(row => row.relevant).sort((a, b) => b.score - a.score);
  return ranked.slice(0, 2).map(({ tool }) => ({ name: tool.name, use: tool.use, check: tool.check, source: tool.source }));
}

// Compact server-owned routing hint. No generated actions, external calls,
// new subscriptions, or automatic changes to a learner's saved roadmap.
export function chooseProWorkflow(level: string, text: string) {
  if (level !== "pro") return undefined;
  const intent = workflowIntent(text);
  if (intent !== "explicit_ai" && intent !== "production") return undefined;
  const domains = requestedDomains(text);
  let sequence: string | undefined;
  if (domains.includes("web-development") && !domains.includes("game-development")) {
    sequence = "Scope -> generate a small responsive draft -> refine and understand essential code -> test mobile, forms, permissions and accessibility -> deploy on a suitable host -> agree handover. Add a backend only when needed.";
  } else if (domains.includes("game-development") || domains.includes("blender-3d")) {
    sequence = "Scope one mechanic or asset -> reuse existing assets or generate a draft -> refine topology, scale, rig and rights as needed -> import and test on target hardware -> finish a playable sample or asset.";
  } else if (domains.includes("ai-automation")) {
    sequence = "Map repetitive work -> prototype with dummy data -> test failures and access controls -> keep human approval for consequential actions -> validate actual time saved.";
  }
  return { intent, ...(sequence && { sequence }) };
}

// Existing educational opportunity catalog, not verified vacancies or income.
export function chooseCareerExperiments(level: string, summary: ReturnType<typeof summarizeCareerProgress> | undefined, query: string) {
  if (level !== "pro" || !summary || !(summary.activeBranch === "freelancing" || /freelanc|earn|income|moneti[sz]|client|business|service|sell|paid work/i.test(query.slice(0, 3200)))) return [];
  const candidates = summary.branches.filter(row => row.completedSessions > 0 || row.branch === summary.activeBranch)
    .sort((a, b) => (b.completedSessions > 0 ? b.completedSessions / Math.max(1,b.totalSessions) : 0) - (a.completedSessions > 0 ? a.completedSessions / Math.max(1,a.totalSessions) : 0));
  // Prefer a deliverable skill over a generic freelancing plan when available.
  const practical = candidates.filter(row => row.branch !== "freelancing");
  const eligible = practical.length ? practical : candidates;
  const requested = requestedDomains(query).filter(branch => branch !== "freelancing");
  // A named deliverable matters more than the learner's highest completion ratio.
  // When none of the requested branches has progress, suggest an educational trial.
  const matching = eligible.filter(row => requested.includes(row.branch));
  const focused = requested.length ? (matching.length ? matching : requested.map(branch => ({ branch }))) : eligible;
  return focused.slice(0, 2).flatMap(row => {
    const experiment = CAREER_CATALOG.find(branch => branch.id === row.branch)?.experiment;
    return experiment ? [{ branch: row.branch, ...experiment }] : [];
  });
}
