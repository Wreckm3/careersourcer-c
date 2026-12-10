import { writeFileSync } from "node:fs";
import { technology } from "../src/data/curriculum/technology";
import { business } from "../src/data/curriculum/business";
import { creative } from "../src/data/curriculum/creative";
import { planOpportunity } from "../src/lib/atlas/opportunityEngine";
export const buildCareerCatalog = () => [technology, business, creative].flatMap(category => category.branches.map(branch => {
  // Synthetic constraints only to retrieve educational examples. The learner's
  // actual readiness, equipment, demand and access must be checked in chat.
  const example = planOpportunity({ branchId: branch.id, device: "computer", minutes: 120, internet: false, readiness: "learning" });
  return { id: branch.id, lessons: branch.lessons.map(lesson => ({ id: lesson.id, title: lesson.title })),
    experiment: example ? { title: example.title, audience: example.audience, sample: example.nextAction, demandCheck: example.demandCheck } : null };
}));
const rows = buildCareerCatalog();
const ids = rows.flatMap(branch => branch.lessons.map(lesson => lesson.id));
if (new Set(ids).size !== ids.length || new Set(rows.map(row => row.id)).size !== rows.length) throw new Error("Ambiguous curriculum IDs; cross-branch attribution would be unsafe.");
writeFileSync(new URL("../supabase/functions/_shared/atlas/careerCatalog.ts", import.meta.url), "// Generated from the authored curriculum. Regenerate with tsx scripts/generate-atlas-career-catalog.ts.\nexport const CAREER_CATALOG: { id: string; lessons: { id: string; title: string }[]; experiment: { title: string; audience: string; sample: string; demandCheck: string } | null }[] = " + JSON.stringify(rows, null, 2) + ";\n");
