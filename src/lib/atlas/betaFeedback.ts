import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";

export const BETA_FEEDBACK_CATEGORIES = [
  { value: "bug", label: "Bug" },
  { value: "poor_ai_response", label: "Poor AI response" },
  { value: "confusing_explanation", label: "Confusing explanation" },
  { value: "learning_difficulty", label: "Learning difficulty" },
  { value: "feature_suggestion", label: "Feature suggestion" },
  { value: "general", label: "General feedback" },
] as const;
export type BetaFeedbackCategory = typeof BETA_FEEDBACK_CATEGORIES[number]["value"];

export const BETA_FEEDBACK_STATUSES = [
  { value: "new", label: "New" },
  { value: "investigating", label: "Investigating" },
  { value: "resolved", label: "Resolved" },
] as const;
export type BetaFeedbackStatus = typeof BETA_FEEDBACK_STATUSES[number]["value"];

export async function submitBetaFeedback(category: BetaFeedbackCategory, description: string, rating: number | null, accessToken: string) {
  const { error } = await supabase.rpc("submit_beta_feedback", {
    _category: category,
    _description: description.trim(),
    _rating: rating,
  }).setHeader("Authorization", `Bearer ${accessToken}`);
  if (error) {
    if (error.message.includes("BETA_FEEDBACK_RATE_LIMIT")) throw new Error("You have reached the feedback limit. Please try again later.");
    if (error.message.includes("BETA_FEEDBACK_ACCESS_REQUIRED")) throw new Error("Your beta access is no longer active.");
    throw new Error("Feedback could not be submitted. Please try again.");
  }
}
