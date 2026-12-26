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

test("the header has its own language and theme buttons and a grey avatar for a guest", async () => {
  const html = await render(`${providers}
import Header from "@/components/Header";
export const html = page(<Header />);`);
  assert.match(html, /aria-label="Language"/);
  assert.match(html, /aria-label="Light theme"/);
  assert.match(html, /<button[^>]*aria-haspopup="dialog"[^>]*aria-label="Log in"[^>]*>\s*<span[^>]*>\s*<img src="\/images\/avatar-guest\.png"/);
  assert.doesNotMatch(html, /btn-small px-4 py-2/);
});

test("the 404 breaks a combo with one miss and links back home", async () => {
  const html = await render(`${providers}
import NotFound from "@/pages/NotFound";
export const html = pageAt("/missing", <NotFound />);`);
  assert.match(html, /<h1[^>]*>.*404.*Page not found.*<\/h1>/);
  assert.match(html, /1 miss/);
  assert.match(html, /99\.75%/);
  assert.match(html, /<a [^>]*href="\/"[^>]*>.*Back home<\/a>/);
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
  for (const id of ["what", "minus", "potential", "milestones", "earned", "marks", "servers", "pictures", "fixed"]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  const soon = JSON.parse(await render(`import { SOON } from "@/lib/soon";\nexport const html = JSON.stringify([...SOON]);`));
  assert.equal(/id="unranked"/.test(html), !soon.includes("unranked"));
  assert.equal(/id="restore"/.test(html), !soon.includes("maps"));
});

test("the FAQ starts with what the program is and says nothing is there that is not", async () => {
  const html = await render(`${providers}
import Faq from "@/pages/Faq";
export const html = pageAt("/faq", <Faq />) + pageAt("/faq#hall", <Faq />) + pageAt("/faq#safe", <Faq />);`);
  const text = textOf(html);
  assert.ok(html.indexOf('id="what"') < html.indexOf('id="lost"'));
  assert.match(text, /What is osu!Scans\?/);
  const soon = JSON.parse(await render(`import { SOON } from "@/lib/soon";\nexport const html = JSON.stringify([...SOON]);`));
  if (soon.includes("maps")) {
    assert.doesNotMatch(text, /you pick yourself in Restore maps/);
  }
  if (soon.includes("unranked")) {
    assert.match(text, /Loved and Unranked come soon/);
  }
  if (!soon.includes("unranked")) {
    assert.doesNotMatch(text, /come soon/);
    assert.match(text, /Loved and Unranked: how much/);
    assert.match(text, /more than twice the best play on osu!/);
  }
  assert.match(text, /Reworks ranks the total pp/);
  assert.match(text, /Only a new published scan updates your place/);
  assert.match(text, /Lost: /);
});

test("the privacy policy starts with a short version and a list of contents", async () => {
  const html = await render(`${providers}
import Privacy from "@/pages/Legal";
export const html = page(<Privacy />);`);
  const text = textOf(html);
  assert.match(text, /In short/);
  assert.match(html, /aria-label="Contents"/);
});

test("lost plays are numbered, open their score and map, and mark practice plays once", async () => {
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
  assert.match(lostTable, /aria-label="Open map"/);
  assert.match(text, /−83\.2 pp/);
  assert.match(top, /aria-label="Practice map: not on osu!"/);
  assert.doesNotMatch(textOf(top), / practice /);
});

test("the badge on the home page sums up the player like the program", async () => {
  const html = await render(`${providers}
import ShareBadge from "@/components/ShareBadge";
export const html = page(<ShareBadge page={${JSON.stringify(scanPage)}} />);`);
  const text = textOf(html);
  assert.match(text, /SamplePlayer/);
  assert.match(text, /earned ≈9,079 reworks ≈−600 pp with Loved \+220\.5 pp lost 54\.2/);
  assert.doesNotMatch(text, /#18,114|8,479 pp ·/);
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
  assert.doesNotMatch(text, /overweighted map/);
  assert.match(html, /aria-label="Overweighted map"/);
  assert.match(text, /nothing holds it today/);
});

test("next to lazer plays stable ones carry Classic, early lazer pp is dimmed, the chart marks the first lazer play in pink", async () => {
  const lazerHistory = {
    ...history,
    firsts_now: [play(400, 1_700_000_000, { lazer: true }), play(600, 1_720_000_000, { lazer: true })],
    first_lazer: 1_700_000_000,
    lazer_since: 1_711_929_600,
  };
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
import ScoreTable from "@/components/ScoreTable";
const row = ${JSON.stringify(lost("Granat"))};
export const html = page(<Milestones history={${JSON.stringify(lazerHistory)}} />) + "|||" + page(<ScoreTable kind="potential" rows={[{ ...row, place: 1, weight: 1, weighted: 415, lost: false, lazer: true, score_time: "2025-01-01T00:00:00Z" }, { ...row, place: 2, weight: 0.95, weighted: 300, lost: false, score_time: "2025-01-02T00:00:00Z" }]} />) + "|||" + page(<Milestones history={${JSON.stringify(history)}} />);`);
  const [milestones, table, stable] = html.split("|||");
  assert.doesNotMatch(milestones, /aria-label="Played on osu!lazer/);
  assert.match(milestones, /title="Played on osu!lazer before 30 January 2024: no pp on osu!"/);
  assert.match(milestones, /title="Classic: played on osu!stable"/, "stable cards next to lazer ones carry Classic");
  assert.match(textOf(milestones), /plays mostly on, since Apr 2024 osu!lazer/);
  assert.match(milestones, /First osu!lazer play: /);
  assert.match(milestones, /class="stroke-lazer\/30"/, "a first lazer play from before lazer gave pp draws a faint line");
  assert.match(textOf(milestones), / — → 100 /, "a lazer play from before lazer gave pp had no pp that day");
  assert.equal((table.match(/title="Classic: played on osu!stable"/g) ?? []).length, 2, "the stable row, phone and desktop");
  assert.doesNotMatch(table, /aria-label="Played on osu!lazer/);
  assert.doesNotMatch(stable, /osu!lazer|Classic: played/);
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
  assert.match(late, / earliest known /);
  assert.doesNotMatch(late, / first /);
  assert.match(late, /≈8,479/);
  assert.match(late, /2015/);
  assert.match(holes, /Replays of some months are missing/);
});

const details = (extra = {}) => ({
  artist: "Artist",
  creator: "Mapper",
  accuracy: 98.65,
  hits: { n300: 500, n100: 5, n50: 2, misses: 1 },
  max_combo: 1700,
  score: 4_100_000,
  grade: "S",
  score_page: "osu/4973600436",
  ...extra,
});

test("the first play without overweighted maps has a card of its own that opens its score", async () => {
  const without = play(500, 1_536_364_800, { then: 503, now: 492, title: "Another Song", beatmap_id: 12, details: details({}) });
  const known = {
    ...history,
    firsts_then: [play(500, 1_530_000_000, { overweighted: true, details: details({ without }) })],
    firsts_now: [],
    regains: [play(400, 1_700_000_000)],
  };
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
export const html = page(<Milestones history={${JSON.stringify(known)}} />);`);
  assert.match(html, /<button[^>]*aria-label="Song 500 \[Expert\]"/);
  assert.match(html, /<button[^>]*aria-label="Another Song \[Expert\]"/);
  assert.doesNotMatch(html, /href="https:\/\/osu\.ppy\.sh\/beatmaps\/500"/);
  assert.match(html, /<a[^>]*href="https:\/\/osu\.ppy\.sh\/beatmaps\/400"[^>]*>Song 400<\/a>/);
  assert.match(html, /<g role="button"[^>]*aria-label="500 pp: Song 500 \[Expert\]/);
  assert.match(textOf(html), /Another Song Expert 8 Sept? 2018 .* ≈503 → 492/);
  assert.doesNotMatch(textOf(html), /first without overweighted/);
  assert.equal((html.match(/aria-label="First without overweighted"/g) ?? []).length, 1);
  assert.match(html, /title="First without overweighted"/);
  assert.equal((html.match(/aria-label="Overweighted map"/g) ?? []).length, 1);
  assert.doesNotMatch(textOf(html), /without it/);
});

test("the score of a milestone shows its play with links to the score and the map", async () => {
  const shown = play(500, 1_590_000_000, { mods: "HDDT", details: details({ loved: true }) });
  const html = await render(`${providers}
import { ScoreCard } from "@/components/ScoreMenu";
import { sheetOf } from "@/lib/milestones";
const play = ${JSON.stringify(shown)};
const card = (sheet) => page(<ScoreCard row={sheet.row} sheet={sheet} lost={false} titleId="t" onClose={() => undefined} />);
export const html = [
  card(sheetOf(play, false, [])),
  card(sheetOf({ ...play, then: 8.256, now: 8.6, beatmap_id: 0, details: { ...play.details, score_page: undefined, loved: false } }, true, ["overweighted map"])),
  String(sheetOf({ ...play, details: undefined }, false, [])),
].join("|||");`);
  const [pp, stars, old] = html.split("|||");
  const text = textOf(pp);
  for (const words of ["Song 500", "by Artist · mapped by Mapper", "Expert", "4,100,000", "98.65%", "1,700x", "Loved", "200 pp today"]) {
    assert.ok(text.includes(words), words);
  }
  assert.match(text, /527 pp/);
  assert.match(pp, /href="https:\/\/osu\.ppy\.sh\/scores\/osu\/4973600436"[^>]*>.*View score/);
  assert.match(pp, /href="https:\/\/osu\.ppy\.sh\/beatmaps\/500"[^>]*>.*Open map/);
  assert.match(textOf(stars), /8\.25 ★/);
  assert.match(textOf(stars), /8\.60★ today/);
  assert.match(textOf(stars), /overweighted map/);
  assert.doesNotMatch(stars, /bg-row-lost/);
  assert.doesNotMatch(stars, /osu\.ppy\.sh\/scores/);
  assert.doesNotMatch(textOf(stars), /Loved|Unknown status/);
  assert.equal(old, "null");
});

test("the score card shows the cover of its map and drops it when there is no set", async () => {
  const shown = play(500, 1_590_000_000, { details: details() });
  const html = await render(`${providers}
import { ScoreCard } from "@/components/ScoreMenu";
import { sheetOf } from "@/lib/milestones";
const play = ${JSON.stringify(shown)};
const card = (sheet) => page(<ScoreCard row={sheet.row} sheet={sheet} lost={false} titleId="t" onClose={() => undefined} />);
export const html = [card(sheetOf(play, false, [])), card(sheetOf({ ...play, beatmapset_id: 0 }, false, []))].join("|||");`);
  const [withSet, withoutSet] = html.split("|||");
  assert.match(withSet, /<img[^>]*src="https:\/\/assets\.ppy\.sh\/beatmaps\/\d+\/covers\/cover\.jpg"[^>]*srcSet="[^"]*cover@2x\.jpg 2x"/);
  assert.doesNotMatch(withoutSet, /covers\/cover/);
});

test("stars can count Loved plays only when the scan has them", async () => {
  const star = (milestone, extra) => play(milestone, 1_590_000_000, { then: milestone + 0.2, now: milestone + 0.3, ...extra });
  const side = (...pass) => ({ pass, full_combo: [], perfect: [] });
  const plain = { ...history, stars: { then: side(star(7)), now: side(star(7)) } };
  const loved = star(8, { details: details({ loved: true }) });
  const both = { ...plain, stars: { ...plain.stars, then_loved: side(star(7), loved), now_loved: side(star(7), loved) } };
  const html = await render(`${providers}
import { StarsView } from "@/components/Milestones";
import { starsOf } from "@/lib/milestones";
const plain = ${JSON.stringify(plain)};
const both = ${JSON.stringify(both)};
const levels = (history, loved) => starsOf(history, { strict: false, loved, unranked: false }).then.pass.map((play) => play.milestone).join(",");
export const html = [page(<StarsView history={plain} />), page(<StarsView history={both} />), levels(plain, true), levels(both, false), levels(both, true)].join("|||");`);
  const [without, withLoved, plainLevels, off, on] = html.split("|||");
  assert.doesNotMatch(textOf(without), /With Loved/);
  assert.match(textOf(withLoved), /With Loved/);
  assert.match(withLoved, /role="checkbox" aria-checked="false"/);
  assert.deepEqual([plainLevels, off, on], ["7", "7", "7,8"]);
});

test("a play on a Loved map says so on its card", async () => {
  const known = { ...history, firsts_then: [play(500, 1_590_000_000, { details: details({ loved: true }) })], regains: [] };
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
export const html = page(<Milestones history={${JSON.stringify(known)}} />);`);
  assert.match(html, /aria-label="Loved map"/);
  assert.doesNotMatch(textOf(html), /Loved map/);
});

test("the mark of a play is always the status of its map and the loss stands under its pp", async () => {
  const html = await render(`${providers}
import ScoreTable from "@/components/ScoreTable";
const row = ${JSON.stringify(lost("Granat"))};
const top = { ...row, place: 1, weight: 1, weighted: 415, lost: true };
export const html = [
  page(<ScoreTable kind="lost" rows={[{ ...row, status: "loved" }]} />),
  page(<ScoreTable kind="potential" rows={[top]} />),
  page(<ScoreTable kind="potential" rows={[{ ...top, lost: false, kept_pp: null }]} />),
].join("|||");`);
  const [loved, lostTop, plain] = html.split("|||");
  assert.match(loved, /aria-label="Loved"/);
  assert.doesNotMatch(loved, /aria-label="Lost play/);
  assert.match(loved, /osu! gives no pp on Loved maps, so the loss counts as if it did/);
  assert.equal(lostTop.match(/aria-label="Ranked"/g)?.length, 2);
  assert.doesNotMatch(lostTop, /aria-label="Lost play/);
  assert.equal(textOf(lostTop).match(/−83\.2 pp/g)?.length, 2);
  assert.doesNotMatch(textOf(plain), /−83\.2 pp/);
});

test("lost plays can be picked by status only when there is more than one", async () => {
  const html = await render(`${providers}
import StatusTicks from "@/components/StatusTicks";
const all = new Set(["ranked", "loved", "unranked"]);
const ticks = (counts, on = all) => page(<StatusTicks counts={counts} on={on} toggle={() => undefined} />);
export const html = [
  ticks({ ranked: 237, loved: 35, unranked: 65 }),
  ticks({ ranked: 237, loved: 0, unranked: 65 }, new Set(["ranked"])),
  ticks({ ranked: 237, loved: 0, unranked: 0 }),
  ticks(undefined),
].join("|||");`);
  const [three, two, one, old] = html.split("|||");
  assert.match(textOf(three), /Ranked · 237 .*Loved · 35 .*Unranked · 65/);
  assert.doesNotMatch(three.match(/<div role="group"[^>]*>/)[0], /bg-row/);
  assert.equal(three.match(/aria-checked="true"/g)?.length, 3);
  assert.doesNotMatch(textOf(two), /Loved/);
  assert.equal(two.match(/aria-checked="false"/g)?.length, 1);
  assert.equal(one, "");
  assert.equal(old, "");
});

test("a page of lost plays asks for the ticked statuses only", async () => {
  const html = await render(`
import { pageQuery } from "@/lib/api";
export const html = [
  pageQuery({ offset: 0, limit: 50 }),
  pageQuery({ offset: 0, limit: 50, statuses: ["loved", "ranked"], gap: true }),
  pageQuery({ offset: 0, limit: 50, statuses: [] }),
  pageQuery({ offset: 0, limit: 50, statuses: ["unranked", "ranked", "loved"] }),
].join("|||");`);
  assert.deepEqual(html.split("|||"), [
    "offset=0&limit=50",
    "offset=0&limit=50&sort=gap&status=ranked,loved",
    "offset=0&limit=50&status=",
    "offset=0&limit=50",
  ]);
});

test("a player without lost plays has no fix bar", async () => {
  const html = await render(`${providers}
import { FixBar } from "@/components/Progress";
export const html = page(<FixBar progress={{ total: 0, fixed: 0, later: 0, medals: [], fixes: [], fixes_total: 0 }} />);`);
  assert.equal(html, "");
});

test("the Potential Top of Lost scores has no ticks and loads its plays as they were sent", async () => {
  const html = await render(`${providers}
import { LostTop } from "@/components/LostTop";
const row = { ...${JSON.stringify(lost("Granat"))}, place: 1, weight: 1, weighted: 415, lost: true };
export const html = page(<LostTop rows={[row, { ...row, title: "Second", place: 2, lost: false }]} />) + "|||" + page(<LostTop rows={[]} />);`);
  const [full, empty] = html.split("|||");
  assert.doesNotMatch(full, /role="checkbox"/);
  assert.match(textOf(full), /Granat.*Second/);
  assert.match(textOf(empty), /No Potential Top/);
});

const extra = (title, kind, pp, more = {}) => ({ ...lost(title), place: 1, weight: 1, weighted: pp, lost: false, kept_pp: null, extra: kind, pp, status: kind === "loved" ? "loved" : "graveyard", ...more });

test("Unranked PP opens on all plays, then the Potential Top, both with their counts", async () => {
  const html = await render(`${providers}
import UnrankedPp from "@/components/UnrankedPp";
const online = [{ ...${JSON.stringify(lost("Online"))}, pp: 400, beatmap_id: 9, place: 1, weight: 1, weighted: 400, lost: false }];
const extras = ${JSON.stringify([extra("Loved", "loved", 500, { beatmap_id: 1, kept_pp: 450, lost: true, kept: extra("Loved kept", "loved", 450, { beatmap_id: 1 }) }), extra("Grave", "unranked", 480, { beatmap_id: 2 }), extra("Train", "practice", 470, { beatmap_id: 3 })])};
export const html = page(<UnrankedPp extras={extras} online={online} lost={[]} currentPp={500} waiting={null} />);`);
  const text = textOf(html);
  assert.match(text, /All plays · 3 .*Potential Top · 2/);
  assert.match(text, /Loved · 1 .*Unranked · 1 .*Practice · 1 .*Lost · 1/);
  assert.match(html, /role="separator"[^>]*>(?:<\/span>)?(?:(?!role="checkbox").)*role="checkbox" aria-checked="false"[^>]*>(?:<span[^>]*>(?:<svg.*?<\/svg>)?<\/span>)?Lost · 1/);
  assert.match(text, / 1 .*Grave.* 2 .*Train.* 3 .*Loved kept/);
  assert.equal(html.match(/role="checkbox" aria-checked="true"/g)?.length, 3);
  assert.doesNotMatch(text, /Ranked · |Count:|Best/);
  assert.doesNotMatch(text, /−50\.0 pp/);
});

test("Lost swaps a lost play for the one osu! kept in All plays and in the Potential Top", async () => {
  const html = await render(`
import { combined, listedPlays, lostCount, topCounts } from "@/lib/combined";
const row = (id, pp, extra, more = {}) => ({ beatmap_id: id, pp, accuracy: 98, extra, status: "loved", lost: false, title: "Map " + id, ...more });
const extras = [row(4, 500, "loved", { lost: true, kept_pp: 260, kept: row(4, 260, "loved", { title: "Kept 4" }) }), row(5, 450, "loved", { lost: true, kept_pp: 100 }), row(6, 300, "unranked"), row(7, 100, "practice")];
const online = [{ beatmap_id: 1, pp: 400, accuracy: 98, status: "ranked", lost: false, title: "Online 1" }];
const lost = [{ beatmap_id: 3, pp: 350, accuracy: 98, status: "ranked", lost: true, title: "Lost 3" }];
const titles = (rows) => rows.map((found) => found.place + " " + found.title);
const all = new Set(["loved", "unranked", "practice"]);
export const html = JSON.stringify({
  off: titles(listedPlays(extras, all)),
  on: titles(listedPlays(extras, new Set([...all, "lost"]))),
  count: [lostCount(extras, all), lostCount(extras, new Set(["unranked"]))],
  topOff: titles(combined(online, lost, extras, new Set(["loved"]), 1000).rows),
  topOn: titles(combined(online, lost, extras, new Set(["loved", "lost"]), 1000).rows),
  counts: topCounts(combined(online, lost, extras, new Set(["loved", "lost"]), 1000).rows),
});`);
  const found = JSON.parse(html);
  assert.deepEqual(found.off, ["1 Map 6", "2 Kept 4", "3 Map 7"]);
  assert.deepEqual(found.on, ["1 Map 4", "2 Map 5", "3 Map 6", "4 Map 7"]);
  assert.deepEqual(found.count, [2, 0]);
  assert.deepEqual(found.topOff, ["1 Online 1", "2 Kept 4"]);
  assert.deepEqual(found.topOn, ["1 Map 4", "2 Map 5", "3 Online 1", "4 Lost 3"]);
  assert.deepEqual(found.counts, { loved: 2, unranked: 0, practice: 0, lost: 3 });
});

test("the Potential Top of Unranked PP always counts the profile and starts with Loved only", async () => {
  const html = await render(`${providers}
import TopTool from "@/components/TopTool";
const online = [{ ...${JSON.stringify(lost("Online"))}, pp: 400, beatmap_id: 9, place: 1, weight: 1, weighted: 400, lost: false }];
const extras = ${JSON.stringify([extra("Loved", "loved", 500, { beatmap_id: 1 }), extra("Grave", "unranked", 480, { beatmap_id: 2 })])};
const lostRows = [{ ...${JSON.stringify(lost("Lost one"))}, pp: 390, beatmap_id: 8, place: null, weight: null, weighted: null, lost: true }];
export const html = page(<TopTool online={online} lost={lostRows} extras={extras} currentPp={500} />) + "|||" + page(<TopTool online={online} lost={[]} extras={extras} currentPp={500} />);`);
  const [full, withoutLost] = html.split("|||");
  const text = textOf(full);
  assert.doesNotMatch(withoutLost, />Lost</);
  assert.match(text, /Loved.*Online/);
  assert.doesNotMatch(text, /Grave|Lost one/);
  const labels = [...full.matchAll(/role="checkbox" aria-checked="(true|false)"[^>]*>(?:<span[^>]*>(?:<svg.*?<\/svg>)?<\/span>)?([^<]+)/g)].map((found) => `${found[2]}:${found[1]}`);
  assert.deepEqual(labels, ["Loved · 1:true", "Unranked:false", "Lost:false"]);
});

test("the combined top counts the profile under every choice of ticks", async () => {
  const html = await render(`
import { combined } from "@/lib/combined";
const row = (id, pp, extra) => ({ beatmap_id: id, pp, accuracy: 98, extra, status: "ranked", lost: false });
const online = [row(1, 400), row(2, 300)];
const lost = [row(3, 350)];
const extras = [row(4, 500, "loved"), row(5, 200, "unranked"), row(6, 100, "practice")];
const kinds = ["loved", "unranked", "practice", "lost"];
const gains = [];
for (let mask = 0; mask < 16; mask += 1) {
  gains.push(combined(online, lost, extras, new Set(kinds.filter((_, bit) => mask & (1 << bit))), 1000).pp - 1000);
}
const none = combined(online, lost, extras, new Set(), 1000);
export const html = JSON.stringify({ gains, none: none.pp, rows: none.rows.length });`);
  const { gains, none, rows } = JSON.parse(html);
  assert.ok(gains.every((gain) => gain >= -1e-9), gains.join(" "));
  assert.ok(Math.abs(none - 1000) < 1e-9);
  assert.equal(rows, 2);
});

test("the home page shows the window of this version in both themes", async () => {
  const dark = await render(`${providers}
import Home from "@/pages/Home";
export const html = page(<Home />);`);
  assert.match(dark, /\/images\/window-milestones\.webp/);
  localStorage.setItem("theme", "light");
  const light = await render(`${providers}
import Home from "@/pages/Home";
import { ThemeContext } from "@/lib/theme";
export const html = page(<ThemeContext.Provider value={{ theme: "light", setTheme: () => undefined }}><Home /></ThemeContext.Provider>);`);
  assert.match(light, /\/images\/window-milestones-light\.webp/);
  assert.match(textOf(dark), /never changes or deletes what is there/);
});

test("after a login from the program the page says where to go and nothing else", async () => {
  const html = await render(`${providers}
import LoginResult from "@/pages/LoginResult";
export const html = pageAt("/oauth/success?source=desktop&username=Sample&user_id=2", <LoginResult />);`);
  const text = textOf(html);
  assert.match(text, /Go back to osu!Scans: the program has your login\./);
  assert.doesNotMatch(text, /From now on/);
  assert.match(html, /href="\/privacy"/);
});

test("the home page carries no notice about what is new", async () => {
  const html = await render(`${providers}
import Home from "@/pages/Home";
export const html = page(<Home />);`);
  assert.doesNotMatch(textOf(html), /New in 7\.27|go up by themselves/);
});

test("Loved and overweighted stand in the corner of a milestone and in words in its score", async () => {
  const both = play(500, 1_590_000_000, { overweighted: true, details: details({ loved: true }) });
  const known = { ...history, firsts_then: [both], firsts_now: [], regains: [] };
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
import { cardNotes } from "@/lib/milestones";
const words = { overweighted: "overweighted map", deleted: "d", fromProfile: "p", fair: "f", earlier: () => "e" };
export const html = [
  page(<Milestones history={${JSON.stringify(known)}} />),
  cardNotes(${JSON.stringify(both)}, words, false),
  cardNotes(${JSON.stringify(both)}, words, true),
  cardNotes(${JSON.stringify(both)}, words, false, true),
  cardNotes(${JSON.stringify(both)}, words, true, true),
].join("|||");`);
  const [shown, card, sheet, fairCard, fairSheet] = html.split("|||");
  assert.equal(fairCard, "");
  assert.equal(fairSheet, "overweighted map · f");
  assert.match(shown, /title="Overweighted map"[^>]*aria-label="Overweighted map"|aria-label="Overweighted map"[^>]*title="Overweighted map"/);
  assert.match(shown, /aria-label="Loved map"/);
  assert.equal(card, "");
  assert.equal(sheet, "overweighted map");
});

test("an Unranked map has its mark in the corner of a milestone", async () => {
  const known = { ...history, firsts_then: [play(500, 1_590_000_000, { details: details({ unranked: true }) })], firsts_now: [], regains: [] };
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
export const html = page(<Milestones history={${JSON.stringify(known)}} />);`);
  assert.match(html, /aria-label="Unranked map"/);
  assert.match(html, /title="Unranked map"/);
});

test("stars can count Unranked plays, and the ranked ones stay", async () => {
  const star = (milestone, time, extra) => play(milestone, time, { then: milestone + 0.2, now: milestone + 0.3, ...extra });
  const unranked = (milestone, time) => star(milestone, time, { title: `Grave ${milestone}`, details: details({ unranked: true }) });
  const side = (...pass) => ({ pass, full_combo: pass, perfect: pass });
  const ranked = side(star(6, 1_590_000_000), star(7, 1_600_000_000), star(9, 1_700_000_000));
  const loved = side(star(6, 1_590_000_000), star(7, 1_600_000_000), star(8, 1_650_000_000, { title: "Loved 8" }), star(9, 1_700_000_000));
  const grave = side(unranked(6, 1_500_000_000), unranked(7, 1_650_000_000), unranked(8, 1_640_000_000), unranked(30, 1_620_000_000));
  const plain = { ...history, stars: { then: ranked, now: ranked } };
  const top = side(star(6, 1_600_000_000));
  const late = side(unranked(1, 1_650_000_000), unranked(5, 1_600_000_000));
  const soon = side(unranked(1, 1_590_000_000));
  const jump = (joining) => ({ ...history, stars: { then: top, now: top, then_unranked: joining, now_unranked: joining } });
  const full = { ...history, stars: { then: ranked, now: ranked, then_loved: loved, now_loved: loved, then_unranked: grave, now_unranked: grave } };
  const html = await render(`${providers}
import { StarsView } from "@/components/Milestones";
import { hasUnrankedStars, starsOf } from "@/lib/milestones";
const plain = ${JSON.stringify(plain)};
const full = ${JSON.stringify(full)};
const titles = (history, choice) => {
  const { then, now } = starsOf(history, choice);
  const lists = [then, now].flatMap((side) => [side.pass, side.full_combo, side.perfect]).map((list) => list.map((play) => play.title).join(","));
  return [...new Set(lists)].join(" / ");
};
export const html = [
  page(<StarsView history={plain} />),
  page(<StarsView history={full} />),
  titles(full, { strict: false, loved: false, unranked: false }),
  titles(full, { strict: false, loved: false, unranked: true }),
  titles(full, { strict: false, loved: true, unranked: true }),
  titles(full, { strict: false, loved: true, unranked: false }),
  titles(plain, { strict: false, loved: true, unranked: true }),
  String(hasUnrankedStars(plain)),
  titles(${JSON.stringify(jump(late))}, { strict: false, loved: false, unranked: true }),
  titles(${JSON.stringify(jump(soon))}, { strict: false, loved: false, unranked: true }),
].join("|||");`);
  const [without, withTick, base, graves, both, lovedOnly, missing, has, afterJump, beforeJump] = html.split("|||");
  assert.deepEqual([afterJump, beforeJump], ["Song 6", "Grave 1,Song 6"]);
  assert.doesNotMatch(textOf(without), /With Unranked/);
  assert.match(textOf(withTick), /With Loved With Unranked/);
  assert.equal(base, "Song 6,Song 7,Song 9");
  assert.equal(graves, "Grave 6,Song 7,Grave 8,Song 9,Grave 30");
  assert.equal(both, "Grave 6,Song 7,Grave 8,Song 9,Grave 30");
  assert.equal(lovedOnly, "Song 6,Song 7,Loved 8,Song 9");
  assert.equal(missing, base);
  assert.equal(has, "false");
});

test("stars can count as osu! medals, alone and with the other ticks", async () => {
  const star = (milestone, title, time, more = {}) => play(milestone, time, { then: milestone + 0.2, now: milestone + 0.3, title, details: details(more) });
  const side = (...pass) => ({ pass, full_combo: [], perfect: [] });
  const empty = side();
  const plain = { ...history, stars: { then: side(star(7, "Any 7", 1_600_000_000)), now: side(star(7, "Any 7", 1_600_000_000)) } };
  const strict = {
    ...plain,
    stars: {
      ...plain.stars,
      then_strict: side(star(6, "Strict 6", 1_610_000_000)),
      now_strict: side(star(6, "Strict 6", 1_610_000_000)),
      then_loved: side(star(7, "Any 7", 1_600_000_000)),
      now_loved: side(star(7, "Any 7", 1_600_000_000)),
      then_loved_strict: side(star(6, "Loved 6", 1_605_000_000, { loved: true })),
      now_loved_strict: side(star(6, "Loved 6", 1_605_000_000, { loved: true })),
      then_unranked: side(star(9, "Grave 9", 1_640_000_000, { unranked: true })),
      now_unranked: side(star(9, "Grave 9", 1_640_000_000, { unranked: true })),
      then_unranked_strict: side(star(8, "Grave 8", 1_640_000_000, { unranked: true })),
      now_unranked_strict: side(star(8, "Grave 8", 1_640_000_000, { unranked: true })),
    },
  };
  const none = { ...plain, stars: { ...plain.stars, then_strict: empty, now_strict: empty } };
  const html = await render(`${providers}
import { StarsView } from "@/components/Milestones";
import { hasStrictStars, starsOf } from "@/lib/milestones";
const strict = ${JSON.stringify(strict)};
const plain = ${JSON.stringify(plain)};
const none = ${JSON.stringify(none)};
const titles = (history, strict, loved, unranked) => {
  const { then, now } = starsOf(history, { strict, loved, unranked });
  return [...new Set([then, now].map((side) => side.pass.map((play) => play.title).join(",")))].join(" / ");
};
export const html = [
  page(<StarsView history={plain} />),
  page(<StarsView history={none} />),
  page(<StarsView history={strict} />),
  titles(strict, true, false, false),
  titles(strict, true, true, false),
  titles(strict, true, false, true),
  titles(strict, true, true, true),
  titles(strict, false, false, true),
  titles(plain, true, true, true),
  titles(none, true, false, false),
  [plain, none, strict].map(hasStrictStars).join(),
].join("|||");`);
  const [without, empties, withTick, alone, loved, grave, all, any, older, noStrict, has] = html.split("|||");
  assert.doesNotMatch(textOf(without), /As osu! medals/);
  assert.doesNotMatch(textOf(empties), /As osu! medals/);
  assert.match(textOf(withTick), /As osu! medals .*With Loved With Unranked/);
  assert.match(withTick, /aria-label="What is As osu! medals\?"/);
  assert.deepEqual([alone, loved, grave, all, any], ["Strict 6", "Loved 6", "Strict 6,Grave 8", "Loved 6,Grave 8", "Any 7,Grave 9"]);
  assert.deepEqual([older, noStrict, has], ["Any 7", "Any 7", "false,false,true"]);
});

test("the profile sets apart what osu! does not count and explains the earned pp", async () => {
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
import ShareBadge from "@/components/ShareBadge";
import { Summary } from "@/pages/Profile";
const scan = { metadata: { user_id: 1, user_identifier: "SamplePlayer" }, summary_stats: { current_pp: 8479, delta_pp: 54.2, unranked_gain: 12 }, history: ${JSON.stringify(history)}, coverage: null };
export const html = [
  page(<Summary page={scan} />),
  page(<Summary page={{ ...scan, history: null }} />),
  page(<ShareBadge page={scan} />),
  page(<Milestones history={scan.history} />),
].join("|||");`);
  const [profile, bare, badge, milestones] = html.split("|||");
  assert.match(textOf(profile), /earned ≈9,079 reworks ≈−600 pp with Loved \+12\.0 pp lost 54\.2/);
  assert.match(profile, /<div[^>]*title="What your plays brought[^"]*"[^>]*>\s*<dt[^>]*>earned/);
  assert.equal((profile.match(/data-apart/g) ?? []).length, 1);
  assert.match(profile, /data-apart[^>]*>\s*<dt[^>]*>pp with Loved/);
  assert.equal((bare.match(/data-apart/g) ?? []).length, 0);
  assert.equal((badge.match(/data-apart/g) ?? []).length, 1);
  assert.match(textOf(milestones), /playing since \d+ peak pp [≈\d,]+ pp earned ≈9,079 pp from reworks ≈−600 pp now 8,479/);
  assert.match(milestones, /title="What your plays brought/);
});

test("tabs that do not fit scroll without a bar and say there is more", async () => {
  const html = await render(`${providers}
import Tabs from "@/components/Tabs";
const tabs = ["Milestones", "Unranked PP", "Lost scores", "Scans"].map((label) => ({ id: label, label }));
export const html = page(<Tabs tabs={tabs} active="Scans" onChange={() => undefined} label="Parts" />);`);
  const list = html.match(/<div[^>]*role="tablist"[^>]*>/)[0];
  assert.match(list, /overflow-x-auto/);
  assert.match(list, /scrollbar-none/);
  assert.match(html, /data-more="(start|end|both|none)"/);
  assert.equal((html.match(/role="tab"/g) ?? []).length, 4);
});

test("what hides at the sides of the tabs is told by how far they are scrolled", async () => {
  const { moreAside } = await import("../src/lib/more.ts");
  assert.equal(moreAside(0, 300, 300), "none");
  assert.equal(moreAside(0, 300, 301), "none");
  assert.equal(moreAside(0, 280, 354), "end");
  assert.equal(moreAside(30, 280, 354), "both");
  assert.equal(moreAside(74, 280, 354), "start");
  assert.equal(moreAside(73.4, 280, 354), "start");
});

test("a tick that adds plays never lowers the best pass", async () => {
  const at = (id, then, now) => ({ ...play(10, 1_500_000_000 + id), beatmap_id: id, title: `Song ${id}`, then, now });
  const side = (...pass) => ({ pass, full_combo: [], perfect: [] });
  const stars = {
    then: side(at(1, 10.13, 10.09)),
    now: side(at(1, 10.13, 10.09)),
    then_loved: side(at(2, 10.02, 6.78)),
    now_loved: side(at(1, 10.13, 10.09)),
    then_unranked: side(at(3, 10.05, 10.04)),
    now_unranked: side(at(3, 10.05, 10.04)),
    then_strict: side(at(4, 9.5, 9.4)),
    now_strict: side(at(4, 9.5, 9.4)),
    then_loved_strict: side(at(5, 9.2, 9.1)),
    now_loved_strict: side(at(5, 9.2, 9.1)),
  };
  const best = async (stars, sources) => {
    const text = await render(`import { bestStars } from "@/lib/milestones";
export const html = JSON.stringify(bestStars(${JSON.stringify({ ...history, stars })}, ${JSON.stringify({ strict: false, loved: false, unranked: false, ...sources })}));`);
    return JSON.parse(text).pass;
  };
  assert.equal(await best(stars, {}), 10.13);
  assert.equal(await best(stars, { loved: true }), 10.13);
  assert.equal(await best(stars, { loved: true, unranked: true }), 10.13);
  assert.equal(await best(stars, { strict: true }), 9.5);
  assert.equal(await best(stars, { strict: true, loved: true }), 9.5);
  const higher = { ...stars, then_loved: side(at(2, 10.5, 6.78)), then_unranked: side(at(3, 10.6, 10.04)) };
  assert.equal(await best(higher, {}), 10.13);
  assert.equal(await best(higher, { loved: true }), 10.5);
  assert.equal(await best(higher, { unranked: true }), 10.6);
  const { now_loved, ...older } = { ...stars, now: side(at(6, 10.4, 10.3)) };
  assert.equal(await best(older, {}), 10.4);
  assert.equal((await best({ then: side(), now: side() }, {})) ?? null, null);
});

test("the line under the reworks names the worst one as the window does, and only a loss is one", async () => {
  const shown = async (reworks, systems = history.systems) =>
    textOf(
      await render(`${providers}
import { Reworks } from "@/components/Milestones";
import { shownHistory } from "@/lib/milestones";
export const html = page(<Reworks history={shownHistory(${JSON.stringify({ ...scanPage, history: { ...history, systems, reworks } })})} />);`),
    );
  const exact = history.systems.map((system) => ({ ...system, approximate: false }));
  assert.match(await shown([{ system: 1, time: 1_600_000_000, before: 5600, after: 5000 }], exact), /0 helped, 1 hurt · worst: Live −600/);
  assert.match(await shown([{ system: 1, time: 1_600_000_000, before: 5600, after: 5000 }]), /worst: Live ≈−600/);
  const gained = await shown([{ system: 1, time: 1_600_000_000, before: 5000, after: 5600 }], exact);
  assert.match(gained, /1 helped, 0 hurt/);
  assert.doesNotMatch(gained, /worst/);
});

test("the place in the Hall breaks into lines in the profile instead of leaving the screen", async () => {
  const html = await render(`${providers}
import { HallTitle } from "@/pages/Profile";
export const html = page(<HallTitle title={{ top: "reworks", place: 1234 }} me="7" />);`);
  assert.equal(textOf(html).trim(), "Hall of Copium: #1,234 in Reworks");
  assert.match(html, /^<a[^>]*href="\/rankings\?me=7"/);
  const look = html.match(/class="([^"]*)"/)[1].split(" ");
  assert.ok(look.includes("max-w-full"), look.join(" "));
  assert.ok(look.includes("whitespace-normal"), look.join(" "));
});

test("switches get smaller on narrow screens, both kinds the same way", async () => {
  const html = await render(`${providers}
import ModeSwitch from "@/components/ModeSwitch";
import Modes from "@/components/Modes";
const options = [{ id: "a", label: "First" }, { id: "b", label: "Second" }];
export const html = [
  page(<ModeSwitch value="a" options={options} onChange={() => undefined} label="Which" />),
  page(<Modes value="a" options={options} onChange={() => undefined} label="Which" />),
].join("|||");`);
  for (const part of html.split("|||")) {
    const look = part.match(/class="([^"]*)"[^>]*>First</)[1].split(" ");
    for (const name of ["max-[400px]:px-2", "max-[400px]:text-[13px]", "max-[340px]:px-1.5", "max-[340px]:text-xs"]) {
      assert.ok(look.includes(name), `${name} is not in ${look.join(" ")}`);
    }
  }
});

test("the language and the theme sit in the header on every screen", async () => {
  const html = await render(`${providers}
import Header from "@/components/Header";
export const html = page(<Header />);`);
  for (const label of ["Language", "Light theme"]) {
    const at = html.indexOf(`aria-label="${label}"`);
    assert.ok(at > 0, label);
    const before = html.slice(Math.max(0, at - 160), at);
    assert.doesNotMatch(before, /class="hidden lg:block">(?:<div class="relative">)?<button[^>]*$/, label);
  }
});

test("the account menu is about the player and holds no language or theme", async () => {
  const html = await render(`${providers}
import { MenuItems } from "@/components/Header";
const me = { id: 7, username: "SamplePlayer" };
export const html = [
  page(<MenuItems me={me} flagged={null} close={() => undefined} t={(key) => key} />),
  page(<MenuItems me={me} flagged={0} close={() => undefined} t={(key) => key} />),
  page(<MenuItems me={null} flagged={null} close={() => undefined} t={(key) => key} />),
].join("|||");`);
  const [player, admin, guest] = html.split("|||");
  assert.match(player, /<a[^>]*href="\/pictures\/7"[^>]*>[\s\S]*?myPictures/);
  assert.match(player, /<a[^>]*href="\/rankings\?me=7"[^>]*>[\s\S]*?myPlace/);
  assert.match(player, /role="switch"[^>]*aria-label="Animations"|aria-label="Animations"[^>]*role="switch"/);
  assert.match(player, /logOut/);
  for (const gone of ["language", "settings", "Light theme", ">admin<"]) {
    assert.ok(!player.includes(gone), gone);
  }
  assert.match(admin, /href="\/admin"/);
  assert.match(guest, /aria-label="Animations"/);
  assert.doesNotMatch(guest, /myPictures|myPlace|logOut/);
});

test("on the narrowest phones Discord moves from the header into the menu", async () => {
  const html = await render(`${providers}
import Header, { MobilePanel } from "@/components/Header";
export const html = page(<Header />) + "|||" + page(<MobilePanel close={() => undefined} t={(key) => key} />);`);
  const [header, panel] = html.split("|||");
  const link = header.match(/<a[^>]*aria-label="Discord"[^>]*>/)[0];
  assert.match(link, /max-\[379px\]:hidden/);
  const inMenu = panel.match(/<a[^>]*href="https:\/\/osu\.scans\.moe\/discord"[^>]*>/);
  assert.ok(inMenu, "the menu has Discord");
  assert.match(inMenu[0], /min-\[380px\]:hidden/);
});

test("a best star opens the score behind it", async () => {
  const at = (id, then, extra = {}) => ({ ...play(Math.floor(then), 1_500_000_000 + id), beatmap_id: id, title: `Song ${id}`, then, now: then, ...extra });
  const side = (pass, perfect) => ({ pass, full_combo: [], perfect });
  const pass = [at(1, 5.5, { details: details() }), at(2, 7.24, { details: details() })];
  const perfect = [at(3, 6.1)];
  const stars = { then: side(pass, perfect), now: side(pass, perfect) };
  const html = await render(`${providers}
import { StarsView } from "@/components/Milestones";
import { shownHistory } from "@/lib/milestones";
export const html = page(<StarsView history={shownHistory(${JSON.stringify({ ...scanPage, history: { ...history, stars } })})} />);`);
  assert.match(html, /<button[^>]*aria-label="best pass 7\.24★"/);
  assert.doesNotMatch(html, /<button[^>]*aria-label="best perfect/);
  assert.match(textOf(html), /6\.10★/);
  const picked = JSON.parse(await render(`import { bestStarPlays } from "@/lib/milestones";
export const html = JSON.stringify(bestStarPlays(${JSON.stringify({ ...history, stars })}, { strict: false, loved: false, unranked: false }));`));
  assert.equal(picked.pass.title, "Song 2");
  assert.equal(picked.perfect.title, "Song 3");
  assert.equal(picked.full_combo, undefined);
});

test("a practice play has its own icon and an unranked one a dashed circle, never the help mark", async () => {
  const html = await render(`${providers}
import ScoreTable from "@/components/ScoreTable";
const row = ${JSON.stringify(lost("Granat"))};
const top = (extra) => page(<ScoreTable kind="potential" rows={[{ ...row, place: 1, weight: 1, weighted: 415, lost: false, extra, status: "graveyard" }]} />);
export const html = top("practice") + "|||" + top("unranked");`);
  const [practice, unranked] = html.split("|||");
  assert.match(practice, /<span role="img" aria-label="Practice map: not on osu!"[^>]*>\s*<svg[^>]*lucide-dumbbell/);
  assert.doesNotMatch(practice, /lucide-circle-help|lucide-help-circle/);
  assert.doesNotMatch(unranked, /lucide-dumbbell|lucide-circle-help|lucide-help-circle/);
  assert.match(unranked, /aria-label="Graveyard"[^>]*>\s*<svg[^>]*lucide-circle-dashed/);
});

test("a reconstruction on its own labels milestones without claiming replay coverage", async () => {
  const html = await render(`${providers}
import Milestones from "@/components/Milestones";
import { restoredHistory, shownHistory } from "@/lib/milestones";
const saved = { restored_history: ${JSON.stringify(history)} };
if (shownHistory(saved) || restoredHistory({restored_history: {...saved.restored_history, points: []}})) throw Error("Unexpected history");
export const html = page(<Milestones history={restoredHistory(saved)} />);`);
  assert.match(textOf(html), /Restored history may be incomplete and does not count towards rankings/);
  assert.doesNotMatch(textOf(html), /Replays of some months are missing/);
});
