import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { radarEdition, selectDailyItems, dailyFeedForReader, retrieveDailyRadar, validRadarRefreshSecret, RADAR_DAILY_QUERY } from "../supabase/functions/_shared/atlas/radarDaily.ts";
const now = Date.parse("2026-12-03T03:30:00Z");
const article = (title: string, path = "story", seendate = "20261203T030000Z") => ({ title, url: `https://kenyanews.go.ke/${path}/`, seendate });
const money = article("Inflation and cost of living in Kenya");
const feed = () => ({ source: "gdelt-doc", stale: false, fetchedAt: new Date(now).toISOString(), items: selectDailyItems([money], now) });

test("daily edition turns over at 6am Kenya time", () => {
  assert.equal(radarEdition(Date.parse("2026-12-03T02:59:59Z")), "2026-12-02");
  assert.equal(radarEdition(Date.parse("2026-12-03T03:00:00Z")), "2026-12-03");
});
test("selects financially relevant news; rejects spam, violent news, off-topic stories and unsafe sources", () => {
  const items = selectDailyItems([money, article("Business guaranteed profit", "scam"), article("Business owner killed", "crime"), article("Digital software update", "unrelated"), article("Budgeting for households", "budget"), { ...money, url: "https://evil.test/news" }], now);
  assert.deepEqual(items.map(i => i.title), [money.title, "Budgeting for households"]);
  assert.ok(items.every(i => i.topic === "Money"));
});
test("duplicate headlines and URLs are removed and result count is capped", () => {
  const articles = [money, money, article(money.title.toUpperCase(), "copy"), ...Array.from({length: 30}, (_, i) => article(`Business funding programme ${i}`, `fund-${i}`))];
  const items = selectDailyItems(articles, now);
  assert.equal(items.length, 20);
  assert.equal(items.filter(i => i.title.toLowerCase() === money.title.toLowerCase()).length, 1);
});
test("reader serves current editions, marks yesterday stale, rejects expired or future data", () => {
  assert.equal(dailyFeedForReader(feed(), "2026-12-03", now)?.stale, false);
  assert.equal(dailyFeedForReader(feed(), "2026-12-03", now + 24*3600_000)?.stale, true);
  assert.equal(dailyFeedForReader(feed(), "2026-12-03", now + 48*3600_000), null);
  assert.equal(dailyFeedForReader(feed(), "2026-12-04", now), null);
  assert.equal(dailyFeedForReader(feed(), "2026-12-03", now - 5*60_000), null);
  assert.equal(dailyFeedForReader({...feed(), items: []}, "2026-12-03", now), null);
});
test("worker requires a dedicated 256-bit secret; blank, malformed or wrong values fail closed", () => {
  const token = "a".repeat(64);
  assert.equal(validRadarRefreshSecret(token, token), true);
  for (const received of [null, "", "a", "b".repeat(64), "z".repeat(64)]) assert.equal(validRadarRefreshSecret(token, received), false);
  assert.equal(validRadarRefreshSecret(undefined, token), false);
});
test("retrieval uses a fixed financial query, timeout and no redirects", async () => {
  const mock = (async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, "api.gdeltproject.org");
    assert.equal(url.searchParams.get("query"), RADAR_DAILY_QUERY);
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal);
    return new Response(JSON.stringify({articles:[money]}));
  }) satisfies typeof fetch;
  assert.equal((await retrieveDailyRadar(mock, () => now)).items.length, 1);
});
test("empty, failed, malformed and oversized upstream responses cannot publish", async () => {
  for (const response of [new Response('{"articles":[]}'), new Response("unavailable", {status:503}), new Response("bad json"), new Response("{}", {headers:{"content-length":"1048577"}}), new Response("x".repeat(1048577))]) {
    await assert.rejects(retrieveDailyRadar(async () => response, () => now));
  }
});
test("entitlement checks precede shared read; worker claims before fetching and publishes only its own claim", () => {
  const reader = readFileSync("supabase/functions/atlas-radar-feed/index.ts", "utf8");
  const worker = readFileSync("supabase/functions/atlas-radar-refresh/index.ts", "utf8");
  assert.ok(reader.indexOf('tier !== "elite"') < reader.indexOf('service.from("atlas_radar_daily_editions")'));
  assert.doesNotMatch(reader, /retrieveDailyRadar\(/);
  assert.ok(worker.indexOf("validRadarRefreshSecret(Deno.env") < worker.indexOf('db.rpc("atlas_radar_claim_daily_edition"'));
  assert.ok(worker.indexOf('db.rpc("atlas_radar_claim_daily_edition"') < worker.indexOf('await retrieveDailyRadar()'));
  assert.match(worker, /\.eq\("claim_id", claim\)\.is\("payload", null\)/);
  assert.match(worker, /ATLAS_RADAR_DAILY_ENABLED/);
  assert.match(readFileSync("supabase/config.toml", "utf8"), /\[functions\.atlas-radar-refresh\]\s+verify_jwt = false/);
});
