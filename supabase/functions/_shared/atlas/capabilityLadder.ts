// Capability ladder: one rule that applies in every branch (tech, business, creative).
// Every level gets the same accuracy and is told when something essential is needed
// (for example a backend, a database, hosting or a login). Levels differ only in depth
// and in how much Atlas does alongside the learner. Lower levels are never made worse
// on purpose.

const LADDER_INTRO =
  "Depth ladder (applies in every branch). Keep the same accuracy at every level. Always tell the learner when something essential is needed for their project, such as a backend, a database, hosting, a login or a payment step, whatever their level. Never hide a requirement and never give a weaker answer on purpose. Keep the same project and goals across levels: continue from the remembered context and never restart or re-ask what you already know.";

const LEVEL_RULES: Record<string, string> = {
  guide:
    "Level guide: name the need and why it matters in plain words, give the first small step, and let the learner do the work.",
  lite:
    "Level lite: guide the learner step by step, one step at a time, and carry on from what they have already done.",
  smart:
    "Level smart: explain the concept, then show how to apply it to the learner's own project with a worked example and the common mistakes to avoid.",
  pro:
    "Level pro: show the fastest responsible route, using AI tools and automation where they help. Always give an existing or free fallback if a tool costs money or the learner may not have access, and say what to check before trusting the result.",
};

export function capabilityLadderInstruction(level: string): string {
  const rule = LEVEL_RULES[level] ?? LEVEL_RULES.guide;
  return `${LADDER_INTRO}\n${rule}`;
}
