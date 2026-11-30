import { createLearningRegistry, type LearningTrack } from "./learningEngine";
import { WEB_MODULES, WEB_STARTER_IDS } from "./webLearningPilot";
import { EXPANDED_LEARNING_TRACKS } from "./expandedLearningTracks";

// Versioned metadata is authored explicitly. Changing module order or rubric meaning
// requires a reviewed version change; no existing StudyFlow IDs are rewritten.
const WEB_METADATA = [
  { id: "semantic-html", skills: ["html-structure", "semantic-markup", "navigation"], prerequisites: [], exampleKind: "code" },
  { id: "responsive-css", skills: ["css-layout", "responsive-design", "keyboard-accessibility"], prerequisites: ["semantic-html"], exampleKind: "code" },
  { id: "javascript-events", skills: ["dom-events", "interaction-state", "keyboard-accessibility"], prerequisites: ["semantic-html"], exampleKind: "code" },
  { id: "forms-validation", skills: ["form-validation", "safe-input-handling"], prerequisites: ["javascript-events"], exampleKind: "code" },
  { id: "debugging-release", skills: ["debugging", "release-testing"], prerequisites: ["responsive-css", "forms-validation"], exampleKind: "text" },
  { id: "independent-capstone", skills: ["requirements", "independent-delivery", "release-testing"], prerequisites: ["debugging-release"], exampleKind: "text" },
] as const;

export const WEB_LEARNING_TRACK: LearningTrack = {
  branchId: "web-development", version: 1, title: "Web Development",
  starterIds: WEB_STARTER_IDS,
  equipmentGuidance: "Use a text editor and browser, preferably on a computer. A phone can be used for reading; practical work needs a suitable editor. All examples are fictional and run locally.",
  modules: WEB_MODULES.map((lesson, index) => {
    const metadata = WEB_METADATA[index];
    if (!metadata || metadata.id !== lesson.id) throw new Error("Web learning metadata no longer matches the reviewed module order");
    return { lesson, skills: metadata.skills, prerequisites: metadata.prerequisites, exampleKind: metadata.exampleKind,
      criteria: lesson.checks.map((description, i) => ({ id: `${lesson.id}-criterion-${i + 1}`, description })) };
  }),
};

// Register authored draft tracks behind the existing pilot gate. Other branches retain existing StudyFlow.
export const learningRegistry = createLearningRegistry([WEB_LEARNING_TRACK, ...EXPANDED_LEARNING_TRACKS]);
