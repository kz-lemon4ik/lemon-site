import assert from "node:assert/strict";
import test from "node:test";
import { providers, render } from "./render.mjs";

const lost = (title, extra = {}) => ({
  replay: null,
  pp: 415,
  kept_pp: 331.8,
  counted_pp: null,
  score: 900000,
  kept_score: 950000,
  beatmap_id: 4633040,
  beatmapset_id: 2190501,
  artist: "Drop",
  title,
  creator: "Sotarks",
  version: "Extra",
  mods: ["HD", "DT"],
  accuracy: 98.65,
  count100: 10,
  count50: 0,
  countMiss: 0,
  rank: "A",
  status: "ranked",
  score_time: "2024-09-03T21:39:00Z",
  ...extra,
});

const play = (milestone, time, extra = {}) => ({
  milestone,
  time,
  then: milestone + 27,
  now: milestone - 300,
  deleted: false,
  overweighted: false,
  title: `Song ${milestone}`,
  version: "Expert",
  beatmap_id: milestone,
  beatmapset_id: 342896,
  ...extra,
});

const history = {
  made_at: 1_790_000_000,
  first_play: 1_460_000_000,
  systems: [
    { start: 1_400_000_000, name: "ppv2", approximate: true },
    { start: 1_600_000_000, name: "Live", approximate: false },
  ],
  points: [
    { time: 1_460_000_000, kept: 100, all: 100 },
    { time: 1_600_000_000, kept: 5000, all: 5000 },
    { time: 1_790_000_000, kept: 8479, all: 8479 },
  ],
  reworks: [{ system: 1, time: 1_600_000_000, before: 5600, after: 5000 }],
  firsts_then: [play(500, 1_590_000_000, { overweighted: true })],
  firsts_now: [],
  regains: [play(500, 1_700_000_000)],
  totals_then: [],
  totals_now: [],
  formulas: [],
  playcounts: [{ time: 1_448_928_000, count: 257 }],
};

const scanPage = {
  metadata: { analysis_timestamp: "2026-11-28T04:03:18Z", user_identifier: "SamplePlayer", user_id: 2 },
  summary_stats: {
    lost_scores_found: 237,
    lost_scores_total: 337,
    current_pp: 8479.2,
    potential_pp: 8533.4,
    delta_pp: 54.2,
    current_global_rank: 18114,
    current_accuracy: 98.52,
    potential_accuracy: 98.41,
    lost_in_top: 55,
    unranked_gain: 220.5,
  },
  lost_scores: [],
  total_count: 0,
  verified: true,
  history,
};

const textOf = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

test("the header has its own language and theme buttons and a Log in button", async () => {
  const html = await render(`${providers}
import Header from "@/components/Header";
export const html = page(<Header />);`);
  assert.match(html, /aria-label="Language"/);
  assert.match(html, /aria-label="Light theme"/);
  assert.match(textOf(html), /Log in/);
});

test("the fix bar shows the fixed lost plays with a hint and no medals", async () => {
  const html = await render(`${providers}
import { FixBar } from "@/components/Progress";
export const html = page(<FixBar progress={{ total: 237, fixed: 0, later: 0, medals: [], fixes: [], fixes_total: 0 }} />);`);
  const text = textOf(html);
  assert.match(text, /Fixed 0 of 237 lost plays/);
  assert.doesNotMatch(text, /Medals/);
  assert.match(html, /role="img"|aria-label="[^"]*"/);
});

test("the FAQ answers the new questions", async () => {
  const html = await render(`${providers}
import Faq from "@/pages/Faq";
export const html = pageAt("/faq", <Faq />) + pageAt("/faq#fixed", <Faq />);`);
  for (const id of ["minus", "potential", "milestones", "unranked", "fixed"]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
});

test("the privacy policy starts with a short version and a list of contents", async () => {
  const html = await render(`${providers}
import Privacy from "@/pages/Legal";
export const html = page(<Privacy />);`);
  const text = textOf(html);
  assert.match(text, /In short/);
  assert.match(html, /aria-label="Contents"/);
});

test("lost plays are numbered, open their score and map, and mark practice plays", async () => {
  const html = await render(`${providers}
import ScoreTable from "@/components/ScoreTable";
const row = ${JSON.stringify(lost("Granat"))};
export const lostHtml = page(<ScoreTable kind="lost" rows={[row, { ...row, title: "Sendan Life", pp: 365, score_time: "2023-09-03T21:39:00Z" }]} />);
export const html = lostHtml + "|||" + page(<ScoreTable kind="potential" rows={[{ ...row, place: 1, weight: 1, weighted: 415, lost: false, extra: "practice", status: "graveyard" }]} />);`);
  const [lostTable, top] = html.split("|||");
  const text = textOf(lostTable);
  assert.match(text, / 1 .*Granat.* 2 .*Sendan Life/);
  assert.doesNotMatch(text, /#1/);
  assert.match(lostTable, /title="View score"/);
  assert.match(lostTable, /aria-label="Open on osu!"/);
  assert.match(text, /−83\.2 pp/);
  assert.match(textOf(top), /practice/);
});

test("the badge on the home page sums up the player like the program", async () => {
  const html = await render(`${providers}
import ShareBadge from "@/components/ShareBadge";
export const html = page(<ShareBadge page={${JSON.stringify(scanPage)}} />);`);
  const text = textOf(html);
  assert.match(text, /SamplePlayer/);
  assert.match(text, /#18,114 · 8,479 pp/);
  for (const words of ["lost pp 54.2", "pp from reworks ≈−600", "peak pp 8,479", "if Loved counted +221"]) {
    assert.ok(text.includes(words), words);
  }
  assert.doesNotMatch(text, /→/);
});

test("milestones name every mark of the chart and cut covers like the program", async () => {
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
export const html = page(<Milestones history={${JSON.stringify(history)}} />);`);
  const text = textOf(html);
  for (const key of ["pp of that day", "first", "again", "by today's formula"]) {
    assert.match(text, new RegExp(`(^| )${key}( |$)`), key);
  }
  for (const old of ["first play worth that pp", "reached again", "first to reach it", "Replays"]) {
    assert.ok(!text.includes(old), old);
  }
  assert.match(html, /covers\/card\.jpg/);
  assert.doesNotMatch(html, /covers\/list\.jpg/);
  assert.match(text, /overweighted map/);
  assert.match(text, /no play worth it today/);
});

test("milestones of a part of the replays say where they start and call nothing first", async () => {
  const page = { ...scanPage, coverage: { kind: "partial", first: 1_625_140_800, missing: 0.4, late: true } };
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
import { shownHistory } from "@/lib/milestones";
const page_ = ${JSON.stringify(page)};
const holes = { ...page_, coverage: { ...page_.coverage, late: false } };
export const html = page(<Milestones history={shownHistory(page_)!} />) + "|||" + page(<Milestones history={shownHistory(holes)!} />);`);
  const [late, holes] = html.split("|||").map(textOf);
  assert.match(late, /Replays here start in Jul 2021/);
  assert.match(late, / earliest here /);
  assert.doesNotMatch(late, / first /);
  assert.match(late, /≈8,479/);
  assert.match(late, /2015/);
  assert.match(holes, /Replays of some months are missing/);
});

test("the home page shows the window of this version in both themes", async () => {
  const dark = await render(`${providers}
import Home from "@/pages/Home";
export const html = page(<Home />);`);
  assert.match(dark, /\/images\/program\.webp/);
  localStorage.setItem("theme", "light");
  const light = await render(`${providers}
import Home from "@/pages/Home";
import { ThemeContext } from "@/lib/theme";
export const html = page(<ThemeContext.Provider value={{ theme: "light", setTheme: () => undefined }}><Home /></ThemeContext.Provider>);`);
  assert.match(light, /\/images\/program-light\.webp/);
  assert.match(textOf(dark), /never changes or deletes what is there/);
});
