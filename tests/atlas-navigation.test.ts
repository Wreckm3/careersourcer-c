import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path: string) => readFileSync(path, "utf8");

test("Atlas is reachable from the landing page before scrolling", () => {
  const landing = source("src/pages/Landing.tsx");
  const header = landing.slice(landing.indexOf('<header'), landing.indexOf('</header>'));
  const hero = landing.slice(landing.indexOf('{/* HERO */}'), landing.indexOf('{/* HOW IT WORKS */}'));
  assert.match(header, /aria-label="Primary navigation"/);
  assert.match(header, /to="\/atlas"/);
  assert.match(hero, /to="\/atlas"/);
  assert.ok(hero.indexOf('to="/atlas"') < hero.indexOf('to="/paths"'));
  assert.match(hero, /to="\/demo"/);
});

test("Atlas is accessible before choosing a category or branch", () => {
  const paths = source("src/pages/PathSelection.tsx");
  assert.ok(paths.indexOf('to="/atlas"') >= 0);
  assert.ok(paths.indexOf('to="/atlas"') < paths.indexOf('categories.map'));
  const category = source("src/pages/Category.tsx");
  assert.match(category, /to="\/atlas"/);
  const branch = source("src/pages/Branch.tsx");
  assert.match(branch, /to="\/atlas"/);
});

test("Profile keeps account actions and founder control but removes duplicate Atlas shortcut", () => {
  const profile = source("src/pages/Profile.tsx");
  assert.doesNotMatch(profile, /navigate\("\/atlas"\)|to="\/atlas"/);
  assert.match(profile, /<FounderDashboardButton\s*\/>/);
  for (const path of ["/journal", "/pricing", "/collaboration"]) {
    assert.ok(profile.includes('navigate("' + path + '")'));
  }
});

test("Direct Atlas entry preserves authentication and the chosen destination", () => {
  const app = source("src/App.tsx");
  const auth = source("src/components/RequireAuth.tsx");
  const signIn = source("src/pages/Auth.tsx");
  assert.match(app, /path="\/atlas" element=\{<RequireAuth>/);
  assert.match(auth, /encodeURIComponent\(next\)/);
  assert.match(signIn, /navigate\(nextPath, \{ replace: true \}\)/);
  assert.doesNotMatch(signIn, /navigate\("\/paths", \{ replace: true \}\)/);
});
