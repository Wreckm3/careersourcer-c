export type AtlasProcessingLevel = "auto" | "instant" | "think" | "deep";
export type AtlasCompletionOperation =
  | "conversation"
  | "curriculum_guidance"
  | "studyflow_assessment"
  | "roadmap_generation"
  | "roadmap_revision";

type StudyFlowOperation = "generate" | "revise" | "assess";

export interface AtlasRoutingContext {
  tier: "free" | "builder" | "professional" | "elite";
  availableCredits: number;
  essentialMode: boolean;
  feature: string;
  messageCharacters: number;
  chatPrompt?: string;
  hasAttachment?: boolean;
  processingLevel?: AtlasProcessingLevel;
  operation?: AtlasCompletionOperation;
}

export interface AtlasRoutingResult {
  level: AtlasProcessingLevel;
  maxOutputTokens: number;
  worstCaseCredits: number;
  worstCaseBudgetMicroKes: bigint;
  essentialMode: boolean;
  reason: string;
}

const LEVEL_COSTS: Record<AtlasProcessingLevel, { credits: number; tokens: number }> = {
  auto: { credits: 2, tokens: 700 },
  instant: { credits: 1, tokens: 400 },
  think: { credits: 8, tokens: 1400 },
  deep: { credits: 20, tokens: 2800 },
};

const OPERATION_OUTPUT_TOKENS: Record<AtlasCompletionOperation, number> = {
  conversation: 700,
  curriculum_guidance: 1000,
  studyflow_assessment: 1000,
  roadmap_generation: 2000,
  roadmap_revision: 2000,
};

export function classifyAtlasCompletionOperation(input: {
  feature: string;
  lessonContext?: unknown;
  teamTaskId?: string;
  studyFlowOperation?: StudyFlowOperation;
}): AtlasCompletionOperation {
  if (input.studyFlowOperation === "assess") return "studyflow_assessment";
  if (input.studyFlowOperation === "generate") return "roadmap_generation";
  if (input.studyFlowOperation === "revise") return "roadmap_revision";
  if (input.lessonContext != null || input.teamTaskId || input.feature === "learning_continuity") {
    return "curriculum_guidance";
  }
  return "conversation";
}

const tierLimit = { free: 700, builder: 1200, professional: 2500, elite: 4000 };

export function chatLimit(prompt: string, tier: AtlasRoutingContext["tier"], attached = false) {
  const cap = tierLimit[tier] ?? 700;
  const request = prompt.trim();
  if (attached) return Math.min(cap, 2500);
  if (/^(hi|hello|hey|thanks|thank you|yo)[!.? ]*$/i.test(request)) return 300;
  const target = /deep research|comprehensive research|in.depth research|research report/i.test(request) ? 4000
    : /detailed|project plan|end.to.end|full guide|continue from|build a|complete guide/i.test(request) ? 2500
    : /compare|alternatives?|pricing|ai tools?|approach:|budget:|recommend for me/i.test(request) ? 2000
    : /step.by.step|tutorial|how (do|can) i|walk me through|generate my prompt|guide me|explain in|animation/i.test(request) || request.length > 180 ? 1500
    : 700;
  return Math.min(cap, target);
}

export function routeAtlasRequest(context: AtlasRoutingContext): AtlasRoutingResult {
  const essentialMode = context.essentialMode || context.availableCredits <= 20;
  const requested = context.processingLevel ?? "auto";
  let level = requested;

  if (essentialMode) level = context.messageCharacters > 2400 ? "instant" : "instant";
  if (level === "deep" && context.tier !== "elite") level = "think";
  if (level === "think" && context.tier === "free") level = "instant";

  const cost = LEVEL_COSTS[level];
  if (cost.credits > context.availableCredits) {
    level = "instant";
  }
  const finalCost = LEVEL_COSTS[level];
  if (finalCost.credits > context.availableCredits) {
    throw new Error("Atlas credits unavailable");
  }
  const maxOutputTokens = context.chatPrompt !== undefined && context.feature === "mentorship"
    ? Math.min(essentialMode ? 700 : 4000, chatLimit(context.chatPrompt, context.tier, context.hasAttachment))
    : context.operation
    ? OPERATION_OUTPUT_TOKENS[context.operation]
    : finalCost.tokens;

  return {
    level,
    maxOutputTokens,
    worstCaseCredits: finalCost.credits,
    worstCaseBudgetMicroKes: BigInt(maxOutputTokens) * 250n,
    essentialMode,
    reason: essentialMode ? "Essential Mentorship Mode" : "Standard mode",
  };
}

export function estimateAtlasInputTokens(messages: readonly { content: string }[], lessonContext: unknown): number {
  const messageCharacters = messages.reduce((sum, message) => sum + message.content.length, 0);
  const lessonCharacters = lessonContext == null ? 0 : JSON.stringify(lessonContext).length;
  return Math.ceil((messageCharacters + lessonCharacters) / 4);
}
