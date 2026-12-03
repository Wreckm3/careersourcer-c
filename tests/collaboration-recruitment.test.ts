import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseRecruitmentList, validatePortfolioUrl, validateTeamApplication, type TeamApplicationInput } from "../src/lib/collaboration/recruitmentValidation.ts";

const input: TeamApplicationInput = { teamId: "team", role: "Designer", skills: "Design, Research", experience: "beginner", contribution: "Make prototypes", motivation: "Learn together", portfolio: "", projectExperience: "", availability: "" };

test("applications require bounded skills, contribution and motivation", () => {
  assert.deepEqual(validateTeamApplication(input).skills, ["Design", "Research"]);
  assert.throws(() => validateTeamApplication({ ...input, motivation: " " }));
  assert.throws(() => validateTeamApplication({ ...input, contribution: "x".repeat(2001) }));
  assert.throws(() => validateTeamApplication({ ...input, skills: "Design, design" }));
  assert.throws(() => validateTeamApplication({ ...input, experience: "expert" }));
  assert.throws(() => validateTeamApplication({ ...input, availability: "x".repeat(201) }));
  assert.throws(() => validateTeamApplication({ ...input, motivation: `bad${String.fromCharCode(0)}input` }));
  assert.throws(() => parseRecruitmentList(Array.from({ length: 11 }, (_, i) => `Skill ${i}`).join(",")));
});

test("portfolio links reject unsafe protocols and credentials", () => {
  assert.equal(validatePortfolioUrl(""), null);
  assert.equal(validatePortfolioUrl("https://example.com/work"), "https://example.com/work");
  for (const value of ["javascript:alert(1)", "http://example.com", "https://user:pass@example.com", "not-a-url"]) assert.throws(() => validatePortfolioUrl(value));
});

test("hub navigation preserves URL-based discovery and avoids private project queries", () => {
  const router = readFileSync("src/App.tsx", "utf8");
  const hub = readFileSync("src/pages/CollaborationHub.tsx", "utf8");
  const discover = readFileSync("src/components/collaboration/RecruitmentDiscover.tsx", "utf8");
  assert.match(router, /path="\/pool" element=\{<Navigate to="\/collaboration\?tab=discover" replace/);
  assert.match(hub, /useSearchParams/);
  assert.match(discover, /next\.set\("team", teamId\)/);
  assert.doesNotMatch(discover, /from\("team_project_(?:messages|tasks|resources)"\)/);
});
