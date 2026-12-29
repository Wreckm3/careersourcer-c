import test from "node:test";
import assert from "node:assert/strict";
import { detectLearningIntent, roadmapRequest } from "../src/lib/atlas/nativeLearning.ts";
import { buildAtlasConversationInstructions, NATIVE_LEARNING_GUIDANCE } from "../supabase/functions/_shared/atlas/mentorProactivity.ts";
import { readFileSync } from "node:fs";
test("explicit roadmap commands route to a proposal",()=>{for(const input of ["Create my learning roadmap for Unity", "Please revise my roadmap for Python", "Make me a study plan for HTML"]) assert.equal(roadmapRequest(input),"proposal",input);});
test("ordinary questions and hypothetical requests never auto-route",()=>{for(const input of ["Can you create a roadmap?", "How do I create a roadmap", "Don't create a roadmap", "Explain roadmap planning", "create a website", "Teach me Python"]) assert.equal(roadmapRequest(input),null,input);});
test("learning card follows learning intent and short followups",()=>{assert.equal(detectLearningIntent([{role:"user",content:"Teach me Python"}],"Adaptive"),true);assert.equal(detectLearningIntent([{role:"user",content:"Teach me Python"},{role:"user",content:"next"}],"Adaptive"),true);assert.equal(detectLearningIntent([{role:"user",content:"Teach me Python"},{role:"user",content:"What is the weather?"}],"Adaptive"),false);assert.equal(detectLearningIntent([],"Learn"),true);});
test("native guidance applies only to mentorship and preserves verification",()=>{assert.ok(buildAtlasConversationInstructions("pro",{},null,"mentorship","").includes(NATIVE_LEARNING_GUIDANCE));assert.ok(!buildAtlasConversationInstructions("pro",{},null,"research","").includes(NATIVE_LEARNING_GUIDANCE));assert.match(NATIVE_LEARNING_GUIDANCE,/Never equate submitted evidence/);});
function readAtlasSource(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

test("conversation-first workspace keeps StudyFlow in the optional learning context", () => {
  const sidebar = readAtlasSource("../src/components/atlas/AtlasSidebar.tsx");
  const workspace = readAtlasSource("../src/pages/AtlasWorkspace.tsx");
  const context = readAtlasSource("../src/components/atlas/AtlasContextPanel.tsx");
  assert.doesNotMatch(sidebar, /onOpenPanel\(\s*["']studyflow["']\s*\)/);

  const contextProps = workspace.match(/<AtlasContextPanel\b[\s\S]*?\/>/)?.[0] ?? "";
  const conversationProps = workspace.match(/<AtlasConversation\b[\s\S]*?\/>/)?.[0] ?? "";
  assert.ok(contextProps, "Atlas must mount a context panel");
  assert.ok(conversationProps, "Atlas must mount a conversation");
  assert.match(contextProps, /learningContent\s*=\s*\{\s*!accessLocked\s*&&\s*!atlasTierLoading\s*&&\s*!authLoading\s*&&\s*!subscriptionLoading\s*\?\s*learningDetails\s*:\s*undefined\s*\}/);
  assert.doesNotMatch(conversationProps, /\blearningContent\s*=/);
  assert.match(workspace, /studyFlowReady\s*\?\s*\(\s*<AtlasStudyFlowPanel\b/);
  assert.match(context, /activePanel\s*===\s*["']learning["']\s*&&\s*\([\s\S]*?\{learningContent\s*&&/);
  assert.match(workspace, /const\s*\[contextOpen,\s*setContextOpen\]\s*=\s*useState\(false\)/);
  assert.match(workspace, /\{!focusMode\s*&&\s*contextOpen\s*&&\s*\([\s\S]*?\{contextPanel\}/);
  assert.match(workspace, /<Sheet\s+open=\{mobileDrawer\s*===\s*["']context["']\}[\s\S]*?\{contextPanel\}/);
});

test("explicit roadmap requests open learning context and preserve StudyFlow generation guards", () => {
  const workspace = readAtlasSource("../src/pages/AtlasWorkspace.tsx");
  assert.match(workspace, /const requestedRoadmap\s*=\s*!retryAttempt\s*&&\s*!files\?\.length\s*&&\s*!vision\s*\?\s*roadmapRequest\(trimmed\)\s*:\s*null/);
  const route = workspace.match(/if\s*\(requestedRoadmap\s*&&\s*studyFlowBranchId\)\s*\{[\s\S]*?await handleGenerateStudyFlow\([^\n]+\);\s*return;\s*\}/)?.[0] ?? "";
  assert.ok(route, "Explicit roadmap requests must use the StudyFlow route");
  assert.match(route, /openContextPanel\(\s*["']learning["']\s*\)/);
  assert.match(route, /if\s*\(!studyFlowReady\s*\|\|\s*studyFlowError\)\s*\{[\s\S]*?return;/);
  assert.match(route, /if\s*\(studyFlow\?\.proposed_roadmap\)\s*\{[\s\S]*?return;/);
  assert.match(route, /await handleGenerateStudyFlow\(studyFlow\?\.active_roadmap\s*\?\s*["']revise["']\s*:\s*["']generate["'],\s*trimmed,\s*trimmed(?:,\s*requestId)?\)/);
  assert.match(workspace, /const openContextPanel\s*=\s*useCallback\([\s\S]*?setActivePanel\(panel\);[\s\S]*?setFocusMode\(false\);[\s\S]*?setContextOpen\(true\);[\s\S]*?setMobileDrawer\(["']context["']\)/);
});
