export const routes = ["Manual", "AI tools", "Hybrid", "Recommend for me"];
export const budgets = ["Free only", "Under KSh 500", "Under KSh 1,000", "Flexible", "Best quality"];

export const devices = ["Android", "iPhone", "Windows", "Mac", "Linux"];
export const followUps = ["Compare alternatives", "Generate my prompt", "Guide me step by step"];
export const resume = ["Continue from here"];
export const partialNotice = "Atlas stopped early. You can continue from here.";

export function guidanceChoices(draft: string, lastAnswer: string, attached: boolean) {
  const route = draft.match(/^Approach: (.+)$/m)?.[1];
  const budget = /\b(budget|free only|no money|already pay|ksh|kes|usd)\b|\$\d/i.test(draft);
  if (!draft.trim() && !attached && lastAnswer.endsWith(partialNotice)) return resume;
  if (/^Device:/m.test(draft) || followUps.includes(draft)) return [];
  if (route === "Manual" || (budget && (route || /^Budget:/m.test(draft)))) {
    return /\b(android|iphone|ios|windows|mac|linux|ipad|macos)\b/i.test(draft) ? [] : devices;
  }
  if (route || (!budget && /what(?: is|['’]s) your budget|how much can you spend/i.test(lastAnswer))) return budgets;
  if (/\b(manually|hybrid|using ai|with ai|ai tools?)\b/i.test(draft)) return [];
  if (!draft.trim() && !attached && lastAnswer) {
    if (/which device|what device|android or iphone/i.test(lastAnswer)) return devices;
    if (!/manual[\s\S]{0,120}hybrid/i.test(lastAnswer) && /\b(prompt|ai tools?|credits?|alternatives?|workflow)\b/i.test(lastAnswer)) return followUps;
  }
  return attached || /\b(make|build|create|produce|develop|design|animate|launch|start|automate|replicate|recreate|can['’]t draw|how to draw)\b/i.test(draft)
    || /manual[\s\S]{0,120}hybrid/i.test(lastAnswer) ? routes : [];
}

export function addChoice(draft: string, choice: string) {
  if (resume.includes(choice)) return "Continue from where your last response stopped. Do not repeat the previous steps.";
  if (followUps.includes(choice)) return choice;
  const label = routes.includes(choice) ? "Approach" : devices.includes(choice) ? "Device" : "Budget";
  return [draft.trimEnd(), label + ": " + choice].filter(Boolean).join("\n");
}
