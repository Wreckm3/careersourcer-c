import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";

export function parseRecruitmentList(value: string): string[] {
  const items = value.split(",").map(item => item.trim()).filter(Boolean);
  if (items.length > 10 || items.some(item => item.length > 80)) throw new Error("Use at most 10 items of 80 characters each.");
  if (new Set(items.map(item => item.toLowerCase())).size !== items.length) throw new Error("Remove duplicate items.");
  return items;
}

export function validatePortfolioUrl(value: string): string | null {
  if (!value.trim()) return null;
  if (value.trim().length > 1000) throw new Error("Portfolio link is too long.");
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Enter a complete HTTPS portfolio link."); }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use an HTTPS portfolio link without credentials.");
  return url.toString();
}

export async function submitTeamApplication(input: { teamId: string; role: string; skills: string; experience: string; contribution: string; portfolio: string }) {
  const role = input.role.trim();
  const contribution = input.contribution.trim();
  if (!role || role.length > 80 || !contribution || contribution.length > 2000) throw new Error("Choose a role and describe your contribution (up to 2,000 characters).");
  if (!["beginner", "intermediate", "advanced"].includes(input.experience)) throw new Error("Choose an experience level.");
  const skills = parseRecruitmentList(input.skills);
  if (!skills.length) throw new Error("Add at least one skill.");
  const { data, error } = await supabase.rpc("submit_team_application", {
    _team_id: input.teamId,
    _preferred_role: role,
    _skills: skills,
    _experience_level: input.experience,
    _intended_contribution: contribution,
    _portfolio_url: validatePortfolioUrl(input.portfolio),
  });
  if (error) throw error;
  return data;
}
