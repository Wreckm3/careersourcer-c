/** Atlas Experience v1: bounded data, never executable model output. */
export type AtlasExperienceTheme = "neutral" | "technology" | "business" | "creative";
export type AtlasQuiz = { v: 1; type: "quiz"; question: string; options: string[]; correctIndex: number; explanation: string };
export type AtlasChoices = { v: 1; type: "choices"; title: string; options: { label: string; prompt: string }[] };
export type AtlasSimulator = { v: 1; type: "business"; title: string; price: number; unitCost: number; units: number; fixedCost: number };
export type AtlasMindMap = { v: 1; type: "mindmap"; title: string; branches: { label: string; detail: string }[] };
export type AtlasExperience = AtlasQuiz | AtlasChoices | AtlasSimulator | AtlasMindMap;
export type AtlasExperienceResult = { text: string; card: AtlasExperience | null; state: "none" | "pending" | "invalid" | "ready" };

export const ATLAS_EXPERIENCE_MAX_CHARS = 1200;
const FENCE = "```atlas-experience";
const plain = (text: string): AtlasExperienceResult => ({ text, card: null, state: "none" });
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
function keys(v: Record<string, unknown>, names: string[]) {
  return Object.keys(v).length === names.length && names.every(k => Object.prototype.hasOwnProperty.call(v, k));
}
function text(v: unknown, max: number): v is string {
  return typeof v === "string" && v.trim().length > 0 && v.length <= max && !Array.from(v).some(c => { const n = c.charCodeAt(0); return (n < 32 && n !== 9 && n !== 10 && n !== 13) || n === 127; });
}
function integer(v: unknown, max: number): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;
}
function distinct(values: string[]) { return new Set(values.map(s => s.trim().toLowerCase())).size === values.length; }

export const BUSINESS_LIMITS = { price: 1000000, unitCost: 1000000, units: 10000, fixedCost: 100000000 } as const;
export type BusinessInputs = Pick<AtlasSimulator, keyof typeof BUSINESS_LIMITS>;
export function validateAtlasExperience(value: unknown): AtlasExperience | null {
  if (!record(value) || value.v !== 1) return null;
  switch (value.type) {
    case "quiz": {
      if (!keys(value, ["v", "type", "question", "options", "correctIndex", "explanation"]) || !text(value.question, 240) || !text(value.explanation, 280) || !Array.isArray(value.options) || value.options.length < 2 || value.options.length > 4 || !value.options.every(s => text(s, 100)) || !distinct(value.options) || !integer(value.correctIndex, value.options.length - 1)) return null;
      return { v: 1, type: "quiz", question: value.question, options: [...value.options], correctIndex: value.correctIndex, explanation: value.explanation };
    }
    case "choices": {
      if (!keys(value, ["v", "type", "title", "options"]) || !text(value.title, 120) || !Array.isArray(value.options) || value.options.length < 2 || value.options.length > 4) return null;
      const options: AtlasChoices["options"] = [];
      for (const option of value.options) {
        if (!record(option) || !keys(option, ["label", "prompt"]) || !text(option.label, 64) || !text(option.prompt, 220)) return null;
        options.push({ label: option.label, prompt: option.prompt });
      }
      if (!distinct(options.map(o => o.label))) return null;
      return { v: 1, type: "choices", title: value.title, options };
    }
    case "business": {
      if (!keys(value, ["v", "type", "title", "price", "unitCost", "units", "fixedCost"]) || !text(value.title, 120) || !integer(value.price, BUSINESS_LIMITS.price) || !integer(value.unitCost, BUSINESS_LIMITS.unitCost) || !integer(value.units, BUSINESS_LIMITS.units) || !integer(value.fixedCost, BUSINESS_LIMITS.fixedCost)) return null;
      return { v: 1, type: "business", title: value.title, price: value.price, unitCost: value.unitCost, units: value.units, fixedCost: value.fixedCost };
    }
    case "mindmap": {
      if (!keys(value, ["v", "type", "title", "branches"]) || !text(value.title, 100) || !Array.isArray(value.branches) || value.branches.length < 2 || value.branches.length > 5) return null;
      const branches: AtlasMindMap["branches"] = [];
      for (const branch of value.branches) {
        if (!record(branch) || !keys(branch, ["label", "detail"]) || !text(branch.label, 64) || !text(branch.detail, 180)) return null;
        branches.push({ label: branch.label, detail: branch.detail });
      }
      if (!distinct(branches.map(b => b.label))) return null;
      return { v: 1, type: "mindmap", title: value.title, branches };
    }
    default: return null;
  }
}

/** A single reserved top-level fence with readable preceding prose is a card.
 * Preserve trailing prose too: the model may place its next action after the activity.
 * Ordinary Markdown/code stays unchanged. Never activate a card while a reply streams. */
export function splitAtlasExperience(content: string, streaming = false): AtlasExperienceResult {
  if (!content.includes(FENCE)) return plain(content);
  const lines = content.split(/\r?\n/);
  let open: { char: string; length: number; reserved: boolean; index: number } | null = null;
  let candidate: { start: number; end: number } | null = null;
  let reservedCount = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!match) continue;
    const [, marks, info] = match;
    if (open) {
      if (marks[0] === open.char && marks.length >= open.length && !info.trim()) {
        if (open.reserved) candidate = { start: open.index, end: i };
        open = null;
      }
      continue;
    }
    // A backtick fence info string cannot itself contain backticks.
    if (marks[0] === "`" && info.includes("`")) continue;
    const reserved = marks === "```" && info.trim() === "atlas-experience";
    if (reserved) reservedCount++;
    open = { char: marks[0], length: marks.length, reserved, index: i };
  }
  if (reservedCount !== 1) return plain(content);
  if (open?.reserved) {
    const fallback = lines.slice(0, open.index).join("\n").trimEnd();
    return fallback.trim() ? { text: fallback, card: null, state: streaming ? "pending" : "invalid" } : plain(content);
  }
  if (!candidate) return plain(content);
  const before = lines.slice(0, candidate.start).join("\n").trimEnd();
  if (!before.trim()) return plain(content);
  const after = lines.slice(candidate.end + 1).join("\n").trim();
  const fallback = after ? `${before}\n\n${after}` : before;
  if (streaming) return { text: fallback, card: null, state: "pending" };
  const raw = lines.slice(candidate.start + 1, candidate.end).join("\n");
  if (raw.length > ATLAS_EXPERIENCE_MAX_CHARS) return { text: fallback, card: null, state: "invalid" };
  try {
    const card = validateAtlasExperience(JSON.parse(raw));
    return { text: fallback, card, state: card ? "ready" : "invalid" };
  } catch { return { text: fallback, card: null, state: "invalid" }; }
}

/** Human-readable copy / future prompt history. No raw widget JSON in model history. */
export function atlasExperiencePlainText(content: string): string {
  const result = splitAtlasExperience(content);
  const card = result.card;
  if (!card) return result.text;
  let summary: string;
  switch (card.type) {
    case "quiz": summary = `Practice: ${card.question}\n${card.options.map((s, i) => `${i + 1}. ${s}`).join("\n")}\nAnswer: ${card.options[card.correctIndex]}. ${card.explanation}`; break;
    case "choices": summary = `${card.title}\n${card.options.map(o => `- ${o.label}: ${o.prompt}`).join("\n")}`; break;
    case "business": summary = `Illustrative scenario: ${card.title}. Price KSh ${card.price}; unit cost KSh ${card.unitCost}; units ${card.units}; fixed cost KSh ${card.fixedCost}.`; break;
    case "mindmap": summary = `${card.title}\n${card.branches.map(b => `- ${b.label}: ${b.detail}`).join("\n")}`; break;
  }
  return `${result.text}\n\n${summary}`;
}

export function clampBusinessValue(key: keyof BusinessInputs, value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(BUSINESS_LIMITS[key], Math.max(0, Math.round(value)));
}
export function calculateAtlasBusiness(input: BusinessInputs) {
  const price = clampBusinessValue("price", input.price);
  const unitCost = clampBusinessValue("unitCost", input.unitCost);
  const units = clampBusinessValue("units", input.units);
  const fixedCost = clampBusinessValue("fixedCost", input.fixedCost);
  const revenue = price * units;
  const variableCost = unitCost * units;
  const grossProfit = revenue - variableCost;
  const operatingResult = grossProfit - fixedCost;
  const contribution = price - unitCost;
  return { revenue, variableCost, grossProfit, operatingResult, breakEvenUnits: contribution > 0 ? Math.ceil(fixedCost / contribution) : null };
}

/** Presentation hint only; never affects routing, eligibility or learning records. */
export function resolveAtlasExperienceTheme(category: string | null | undefined, prompt = ""): AtlasExperienceTheme {
  const q = prompt.slice(0, 2000).toLowerCase();
  const matches: AtlasExperienceTheme[] = [];
  if (/\b(python|javascript|typescript|react|coding|programming|software|api|database|unity|unreal|game dev|cybersecurity|html|css)\b/.test(q)) matches.push("technology");
  if (/\b(business|profit|revenue|pricing|sales|marketing|budget|entrepreneurship|finance|freelancing|e-commerce)\b/.test(q)) matches.push("business");
  if (/\b(blender|animation|photography|graphic design|video editing|music production|illustration|artwork|typography|creative)\b/.test(q)) matches.push("creative");
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return "neutral";
  return category === "technology" || category === "business" || category === "creative" ? category : "neutral";
}
