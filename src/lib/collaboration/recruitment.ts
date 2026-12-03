import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { validateTeamApplication, type TeamApplicationInput } from "./recruitmentValidation";
export { parseRecruitmentList, validatePortfolioUrl, validateTeamApplication, type TeamApplicationInput } from "./recruitmentValidation";

export async function submitTeamApplication(input: TeamApplicationInput) {
  const valid = validateTeamApplication(input);
  const { data, error } = await supabase.rpc("submit_team_application", {
    _team_id: input.teamId,
    _preferred_role: valid.role,
    _skills: valid.skills,
    _experience_level: input.experience,
    _intended_contribution: valid.contribution,
    _motivation: valid.motivation,
    _portfolio_url: valid.portfolio,
    _project_experience: valid.projectExperience,
    _availability: valid.availability,
  });
  if (error) throw error;
  return data;
}
