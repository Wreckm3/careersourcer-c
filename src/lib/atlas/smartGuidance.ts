export const routes = ["Manual", "AI tools", "Hybrid", "Recommend for me"];
export const budgets = ["Free only", "Under KSh 500", "Under KSh 1,000", "Flexible", "Best quality"];

export function guidanceChoices(draft: string, lastAnswer: string, attached: boolean) {
  const route = draft.match(/^Approach: (.+)$/m)?.[1];
  const budget = /\b(budget|free only|no money|already pay|ksh|kes|usd)\b|\$\d/i.test(draft);
  if (route === "Manual" || (budget && (route || /^Budget:/m.test(draft)))) return [];
  if (route || (!budget && /what(?: is|['’]s) your budget|how much can you spend/i.test(lastAnswer))) return budgets;
  if (/\b(manually|hybrid|using ai|with ai|ai tools?)\b/i.test(draft)) return [];
  return attached || /\b(make|build|create|produce|develop|design|animate|launch|start|automate|replicate|recreate|can['’]t draw|how to draw)\b/i.test(draft)
    || /manual[\s\S]{0,120}hybrid/i.test(lastAnswer) ? routes : [];
}

export function addChoice(draft: string, choice: string) {
  const label = routes.includes(choice) ? "Approach" : "Budget";
  return [draft.trimEnd(), label + ": " + choice].filter(Boolean).join("\n");
}
