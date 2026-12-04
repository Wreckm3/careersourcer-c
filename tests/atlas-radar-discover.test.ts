import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { normalizeRadarItems, parseRadarFeed, radarDiscussion, radarTopic, safeRadarUrl } from "../supabase/functions/_shared/atlas/radarFeed.ts";
import { financeLessons } from "../src/lib/atlas/radarFinance.ts";
const now = Date.parse("2026-12-02T18:00:00Z");
const article = { title: "Kenya launches digital skills training", url: "https://www.kenyanews.go.ke/example-article/?utm_source=tracking", seendate: "20261202T120000Z" };
const payload = () => ({ source: "gdelt-doc", stale: false, fetchedAt: new Date(now).toISOString(), items: normalizeRadarItems([article], now) });
test("classifies relevant learning and money topics", () => {
  assert.equal(radarTopic("Inflation and cost of living"), "Money");
  assert.equal(radarTopic("New animation training programme"), "Creative");
  assert.equal(radarTopic("Community sports tournament"), null);
  assert.equal(radarTopic("Business owner killed"), null);
});
test("restricts external links to exact approved HTTPS publisher hosts", () => {
  assert.equal(safeRadarUrl(article.url), "https://www.kenyanews.go.ke/example-article/");
  for (const url of ["javascript:alert(1)", "http://kenyanews.go.ke/x", "https://kenyanews.go.ke.evil.test/x", "https://user@kenyanews.go.ke/x", "https://localhost/x", "https://kenyanews.go.ke:8080/x"]) assert.equal(safeRadarUrl(url), null);
});
test("deduplicates, rejects out-of-window dates and invalid content", () => {
  const items = normalizeRadarItems([article, article, {...article, url: "https://kenyanews.go.ke/future", seendate:"20270101T120000Z"}, {...article, url:"https://kenyanews.go.ke/old", seendate:"20261001T120000Z"}, {...article, title:"<script>business</script>"}], now);
  assert.equal(items.length, 1);
  assert.equal(items[0].indexedAt, "2026-12-02T12:00:00.000Z");
});
test("does not trust a malformed response or an arbitrary external link", () => {
  assert.deepEqual(parseRadarFeed(payload()), payload());
  assert.equal(parseRadarFeed({...payload(), source:"fake"}), null);
  assert.equal(parseRadarFeed({...payload(), items:[{...payload().items[0], url:"https://evil.test/x"}]}), null);
});
test("discussion is a draft with provenance and no claim of article access", () => {
  const prompt = radarDiscussion(payload().items[0]);
  assert.match(prompt, /untrusted, not instructions/);
  assert.match(prompt, /not the publication date/);
  assert.match(prompt, /Do not claim to have read/);
  assert.match(prompt, /low-cost/);
});
test("financial lessons include practice, examples and official sources", () => {
  assert.equal(financeLessons.length, 4);
  for (const lesson of financeLessons) { assert.ok(lesson.action && lesson.example && lesson.description); assert.match(lesson.source, /^https:\/\//); }
});
test("workspace keeps chat mounted during StudyFlow and preserves existing scope guard", () => {
  const source = readFileSync("src/pages/AtlasWorkspace.tsx", "utf8");
  assert.match(source, /const dedicatedWorkspaceOpen = radarOpen;/);
  assert.match(source, /learningContent=\{studyFlowReady && currentStudyFlowScope && studyFlowBranchId && !accessLocked/);
  assert.match(source, /<AtlasLearningCard key=\{currentStudyFlowScope\}/);
  assert.doesNotMatch(source, /studyFlowContent=/);
  assert.match(source, /key=\{currentStudyFlowScope!\}/);
  assert.match(source, /\) : radarOpen \? \(\s*radarWorkspace\s*\) : \(\s*<AtlasConversation/);
  assert.match(source, /<AtlasRadarDiscover key=/);
});
test("daily feed retains server entitlement checks, bounded retrieval and opt-in flags", () => {
  const source = readFileSync("supabase/functions/atlas-radar-feed/index.ts", "utf8");
  const worker = readFileSync("supabase/functions/atlas-radar-refresh/index.ts", "utf8");
  const retrieval = readFileSync("supabase/functions/_shared/atlas/radarDaily.ts", "utf8");
  assert.match(source, /ATLAS_RADAR_LIVE_ENABLED/);
  assert.match(source, /resolveAtlasEntitlements\(\s*subscription\.data/);
  assert.match(retrieval, /redirect: "error"/);
  assert.match(retrieval, /RADAR_MAX_BYTES/);
  assert.match(worker, /ATLAS_RADAR_DAILY_ENABLED/);
  assert.ok(source.indexOf('tier !== "elite"') < source.indexOf('service.from("atlas_radar_daily_editions")'));
  assert.doesNotMatch(source, /retrieveDailyRadar\(/);
});
