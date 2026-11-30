import { visibleLearningModules, type LearningAccess, type LearningTrack } from "./learningEngine";
import { deriveAdaptiveRecovery } from "./adaptiveRecovery";
import { deriveMastery, type MasteryAssessment, type MasteryEvidence, type MasteryLesson } from "./masteryRecovery";

type StudyLesson = MasteryLesson & { objective: string; completionCriteria: string };
export type StudyFlowLearningInput = {
  branchId: string | null;
  roadmapBranchId: string | null;
  revision: number;
  track: LearningTrack | undefined;
  access: LearningAccess;
  adaptive?: boolean;
  lessons: readonly StudyLesson[];
  evidence: readonly (MasteryEvidence & { branch_id: string })[];
  assessments: readonly MasteryAssessment[];
};

const normalize = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
const matches = (texts: readonly string[], phrase: string) => texts.some(text => normalize(text).includes(normalize(phrase)));

/** Advisory only: authored skill labels are not assessed outcomes. Never modifies StudyFlow mastery. */
export function recommendStudyFlowPractice(input: StudyFlowLearningInput) {
  const { track, access, branchId, roadmapBranchId, revision, lessons } = input;
  if (!track || !branchId || track.branchId !== branchId || roadmapBranchId !== branchId ||
      !Number.isSafeInteger(revision) || revision < 1 || access === "hidden") return null;
  const evidence = input.evidence.filter(item => item.branch_id === branchId);
  const mastery = (input.adaptive ? deriveAdaptiveRecovery(input)?.mastery : null) ?? deriveMastery(lessons, revision, evidence, input.assessments);
  const next = mastery.next;
  if (!next || next.status === "awaiting_assessment" || next.status === "criteria_met") return null;
  const lesson = lessons.find(item => item.id === next.lesson.id);
  if (!lesson) return null;
  const gapText = next.assessment?.remainingGaps ?? [];
  const lessonText = [lesson.title, lesson.objective, lesson.completionCriteria, lesson.exercise];
  const candidates = visibleLearningModules(track, access).map(entry => {
    const gapSkills = entry.skills.filter(skill => matches(gapText, skill));
    const lessonSkills = entry.skills.filter(skill => matches(lessonText, skill));
    return { entry, gapSkills, lessonSkills, score: gapSkills.length * 10 + lessonSkills.length };
  }).filter(candidate => candidate.score > 0).sort((a, b) => b.score - a.score);
  const best = candidates[0];
  // Ambiguous or unrelated matches should not be dressed up as personalized recommendations.
  if (!best || candidates[1]?.score === best.score) return null;
  const visible = new Set(visibleLearningModules(track, access).map(entry => entry.lesson.id));
  const prerequisiteTitles = best.entry.prerequisites.map(id =>
    visible.has(id) ? track.modules.find(entry => entry.lesson.id === id)?.lesson.title ?? id : "Earlier curriculum module");
  return {
    lessonId: lesson.id,
    moduleId: best.entry.lesson.id,
    title: best.entry.lesson.title,
    skills: [...new Set([...best.gapSkills, ...best.lessonSkills])],
    practice: best.entry.lesson.practice,
    recovery: best.entry.lesson.recovery,
    prerequisiteTitles,
    reason: best.gapSkills.length ? "saved_gap" as const : "lesson_topic" as const,
  };
}
