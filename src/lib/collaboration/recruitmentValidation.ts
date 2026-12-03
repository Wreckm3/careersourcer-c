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

export type TeamApplicationInput = { teamId: string; role: string; skills: string; experience: string; contribution: string; motivation: string; portfolio: string; projectExperience: string; availability: string };

export function validateTeamApplication(input: TeamApplicationInput) {
  const role = input.role.trim();
  const contribution = input.contribution.trim();
  const motivation = input.motivation.trim();
  if (!role || role.length > 80 || !contribution || contribution.length > 2000) throw new Error("Choose a role and describe your contribution (up to 2,000 characters).");
  if (!motivation || motivation.length > 2000) throw new Error("Explain why you want to join (up to 2,000 characters).");
  if (input.projectExperience.trim().length > 1000 || input.availability.trim().length > 200) throw new Error("Project experience or availability is too long.");
  const containsControl = [...[role, input.skills, contribution, motivation, input.projectExperience, input.availability].join("")].some(char => {
    const code = char.charCodeAt(0);
    return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127;
  });
  if (containsControl) throw new Error("Remove unsupported control characters.");
  if (!["beginner", "intermediate", "advanced"].includes(input.experience)) throw new Error("Choose an experience level.");
  const skills = parseRecruitmentList(input.skills);
  if (!skills.length) throw new Error("Add at least one skill.");
  return { role, skills, contribution, motivation, portfolio: validatePortfolioUrl(input.portfolio), projectExperience: input.projectExperience.trim(), availability: input.availability.trim() };
}
