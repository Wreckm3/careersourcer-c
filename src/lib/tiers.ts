/**
 * Subscription tiers — single source of truth.
 *
 * Tier order defines access: any tier includes benefits of tiers below it.
 * Prices are display-only; real amounts live server-side when checkout ships.
 */

export type Tier = "free" | "builder" | "professional" | "elite";

export const TIER_ORDER: Tier[] = ["free", "builder", "professional", "elite"];

export interface TierPlan {
  id: Tier;
  name: string;
  tagline: string;
  priceKes: number;         // 0 for free
  priceDisplay: string;
  atlasLevel: "guide" | "lite" | "smart" | "pro";
  features: string[];
  ctaLabel: string;
  highlight?: boolean;
}

export const PLANS: Record<Tier, TierPlan> = {
  free: {
    id: "free",
    name: "Explorer",
    tagline: "Learn with a recurring Atlas allowance when public access is released.",
    priceKes: 0,
    priceDisplay: "Free",
    atlasLevel: "guide",
    ctaLabel: "Start free",
    features: [
      "Lessons with practical projects",
      "100 Atlas credits each UTC month when free access is open",
      "Atlas access remains subject to pilot and age-eligibility safeguards",
      "Atlas remembers your project and goals",
      "Builder tips throughout lessons",
      "Free curated video library",
      "Progress and streak tracking",
    ],
  },
  builder: {
    id: "builder",
    name: "Basic",
    tagline: "Get help planning and working through your projects with Atlas.",
    priceKes: 99,
    priceDisplay: "KSh 99 / month",
    atlasLevel: "lite",
    ctaLabel: "Go Basic",
    features: [
      "Everything in Explorer",
      "Practical Atlas mentorship",
      "Focus Mode",
      "Personalized learning priorities",
      "Beginner roadmaps and milestone planning",
      "Step-by-step guidance that carries on across sessions",
    ],
  },
  professional: {
    id: "professional",
    name: "Plus",
    tagline: "Get more detailed help with projects and learning.",
    priceKes: 299,
    priceDisplay: "KSh 299 / month",
    atlasLevel: "smart",
    highlight: true,
    ctaLabel: "Go Plus",
    features: [
      "Everything in Basic",
      "Expanded project and learning context",
      "Detailed project feedback",
      "Skill-gap guidance",
      "Explains each concept and shows how to apply it to your own project",
      "Support for picking up where you left off, when available",
    ],
  },
  elite: {
    id: "elite",
    name: "Pro",
    tagline: "Plan your career and projects, with additional tools as they become available.",
    priceKes: 499,
    priceDisplay: "KSh 499 / month",
    atlasLevel: "pro",
    ctaLabel: "Go Pro",
    features: [
      "Everything in Plus",
      "More room for Atlas to use project context",
      "The fastest AI-assisted route, with a free fallback when tools cost money",
      "Career and collaboration strategy",
      "Project portfolio planning",
      "Future opportunities and team intelligence when available",
    ],
  },
};

export const rank = (t: Tier) => TIER_ORDER.indexOf(t);

/** Does `have` cover the required tier? */
export const meetsTier = (have: Tier, required: Tier) => rank(have) >= rank(required);

/** Nice label for the next tier up (used in upgrade CTAs). */
export const nextTier = (t: Tier): Tier | null => {
  const i = rank(t);
  return i >= 0 && i < TIER_ORDER.length - 1 ? TIER_ORDER[i + 1] : null;
};
