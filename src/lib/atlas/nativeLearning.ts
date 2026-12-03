/** Deliberately conservative routing: only an explicit imperative can invoke a metered proposal. */
export function roadmapRequest(input: string): "proposal" | null {
  const value = input.trim();
  if (value.length > 1200 || /[?\n]/.test(value)) return null;
  if (/^(?:please\s+)?(?:create|generate|make|design|build|revise|update|adjust|change)\s+(?:(?:me|for me)\s+)?(?:(?:a|an|my|our|the|new)\s+)?(?:(?:personalized|personal|new|current|existing)\s+)?(?:learning\s+(?:plan|roadmap)|study\s+(?:plan|roadmap)|roadmap|studyflow)(?:\s|[.!:]|$)/i.test(value)) return "proposal";
  return null;
}
export function detectLearningIntent(messages: readonly { role: string; content: string }[], mode: string): boolean {
  if (mode === "Learn" || mode === "Challenge") return true;
  // Keep continuity on short follow-ups after a learning request, but not on unrelated requests.
  const users = messages.filter(m => m.role === "user");
  const last = users[users.length - 1]?.content ?? "";
  const learning = /\b(?:learn(?:ing)?|teach|lesson|roadmap|study(?:flow)?|practi[sc]e|exercise|quiz|assessment|mastery|curriculum|learning plan)\b/i;
  return learning.test(last) || (/^(?:yes|ok(?:ay)?|next|continue|done|i understand|show me|explain more)[.!\s]*$/i.test(last.trim()) && users.slice(-3,-1).some(m=>learning.test(m.content)));
}
