import assert from "node:assert/strict";
import test from "node:test";
import { providers, render } from "./render.mjs";

const textOf = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

async function hall(expression) {
  return JSON.parse(await render(`import * as hall from "@/lib/hall";\nexport const html = JSON.stringify(${expression});`));
}

const view = (path, query = "") => `hall.viewOf(${JSON.stringify(path)}, new URLSearchParams(${JSON.stringify(query)}))`;

test("the hall opens at the reworks, and every top has its own address", async () => {
  const plain = { plays: false, known: false, gained: false, replay: false, page: 1, me: null };
  assert.deepEqual(await hall(view(undefined)), { top: "reworks", ...plain });
  assert.deepEqual(await hall(view("loved")), { top: "loved", ...plain });
  assert.deepEqual(await hall(view("unranked")), { top: "unranked", ...plain });
  assert.deepEqual(await hall(view("lost")), { top: "lost", ...plain });
  assert.deepEqual(await hall(view("lost", "view=plays&replay=1&page=3")), { ...plain, top: "lost", plays: true, replay: true, page: 3 });
  assert.deepEqual(await hall(view("lost", "known=1")), { ...plain, top: "lost", known: true });
  assert.deepEqual(await hall(view(undefined, "order=gained&me=1234567")), { ...plain, top: "reworks", gained: true, me: "1234567" });
});

test("a filter that a top does not have is not applied to it", async () => {
  assert.equal((await hall(view(undefined, "view=plays"))).plays, false);
  assert.equal((await hall(view("lost", "order=gained"))).gained, false);
  assert.equal((await hall(view("loved", "view=plays&replay=1"))).replay, false);
  assert.equal((await hall(view("lost", "replay=1"))).replay, false);
  assert.equal((await hall(view("lost", "view=plays&known=1"))).known, false);
  assert.equal((await hall(view("lost", "known=1&me=2"))).me, null);
  assert.equal((await hall(view("lost", "view=plays&me=2"))).me, null);
  for (const me of ["", "abc", "12345678901", "1 OR 1", "-5"]) {
    assert.equal((await hall(view("lost", `me=${encodeURIComponent(me)}`))).me, null, me);
  }
  for (const page of ["", "0", "-1", "1.5", "x", "1e9x"]) {
    assert.equal((await hall(view("lost", `page=${page}`))).page, 1, page);
  }
});

test("a link carries only what differs from the plain top and comes back as the same view", async () => {
  const links = await hall(`[
    hall.linkTo({ top: "reworks" }),
    hall.linkTo({ top: "reworks", gained: true, page: 2 }),
    hall.linkTo({ top: "lost", plays: true, replay: true }),
    hall.linkTo({ top: "lost", known: true }),
    hall.linkTo({ top: "loved", page: 1 }),
    hall.linkTo({ top: "unranked", plays: true }),
    hall.linkTo({ top: "lost", me: "2" }),
  ]`);
  assert.deepEqual(links, [
    "/rankings",
    "/rankings?order=gained&page=2",
    "/rankings/lost?view=plays&replay=1",
    "/rankings/lost?known=1",
    "/rankings/loved",
    "/rankings/unranked?view=plays",
    "/rankings/lost?me=2",
  ]);
  for (const link of links) {
    const { pathname, search } = new URL(link, "https://osu.scans.moe");
    const top = pathname.split("/")[2];
    assert.equal(await hall(`hall.linkTo(${view(top, search.slice(1))})`), link);
  }
});

test("the earlier addresses of the hall lead to the same place", async () => {
  const moved = (top, query = "") => hall(`hall.movedTo(${JSON.stringify(top)}, new URLSearchParams(${JSON.stringify(query)}))`);
  assert.equal(await moved("plays"), "/rankings/lost?view=plays");
  assert.equal(await moved("plays", "replay=1&page=2"), "/rankings/lost?view=plays&replay=1&page=2");
  assert.equal(await moved("known"), "/rankings/lost?known=1");
  assert.equal(await moved("reworks", "order=gained"), "/rankings?order=gained");
  assert.equal(await moved("nonsense"), "/rankings");
  assert.equal(await moved("constructor"), "/rankings");
  for (const top of ["loved", "unranked", "lost"]) {
    assert.equal(await moved(top), null);
  }
  assert.equal(await hall(`hall.movedTo(undefined, new URLSearchParams())`), null);
});

test("the server is asked for the top, the order and the well-known players", async () => {
  const query = (top, query) => hall(`hall.listQuery(${view(top, query)})`);
  assert.equal(await query(undefined), "top=reworks");
  assert.equal(await query(undefined, "order=gained"), "top=reworks&order=gained");
  assert.equal(await query("lost"), "top=lost");
  assert.equal(await query("loved"), "top=loved");
});

const shown = (top, value, rough = false) => hall(`hall.shownValue(${JSON.stringify(top)}, ${value}, ${rough}, { whole: (n) => String(Math.round(n)), tenths: (n) => n.toFixed(1) })`);

test("a number says by its sign and colour whether pp was lost or gained", async () => {
  assert.deepEqual(await shown("reworks", -604.3), { text: "−604 pp", tone: "down" });
  assert.deepEqual(await shown("reworks", 119.6), { text: "+120 pp", tone: "up" });
  assert.deepEqual(await shown("reworks", -0.4), { text: "0 pp", tone: "none" });
  assert.deepEqual(await shown("reworks", 0.4), { text: "0 pp", tone: "none" });
  assert.deepEqual(await shown("reworks", -604.3, true), { text: "≈ −604 pp", tone: "down" });
  assert.deepEqual(await shown("lost", 54.23), { text: "−54.2 pp", tone: "down" });
  assert.deepEqual(await shown("lost", 0.04), { text: "0.0 pp", tone: "none" });
  assert.deepEqual(await shown("loved", 12.5), { text: "+12.5 pp", tone: "up" });
  assert.deepEqual(await shown("unranked", 0), { text: "0.0 pp", tone: "none" });
  assert.deepEqual(await shown("unranked", null), { text: "–", tone: "none" });
});

test("only a place with something behind it is golden", async () => {
  const gold = (top, value, place, gained = false) => hall(`hall.golden({ top: ${JSON.stringify(top)}, gained: ${gained} }, ${value}, ${place})`);
  assert.equal(await gold("lost", 54.2, 1), true);
  assert.equal(await gold("lost", 54.2, 4), false);
  assert.equal(await gold("lost", 0.04, 1), false);
  assert.equal(await gold("reworks", -604, 3), true);
  assert.equal(await gold("reworks", 12, 1), false);
  assert.equal(await gold("reworks", -604, 1, true), false);
  assert.equal(await gold("reworks", 12, 1, true), true);
  assert.equal(await gold("loved", null, 1), false);
});

test("the title of a profile is its best place among the tops that are open", async () => {
  const best = (places, soon) => hall(`hall.bestPlace(${JSON.stringify(places)}, new Set(${JSON.stringify(soon)}))`);
  const places = { reworks: 12, loved: 3, unranked: 7, lost: 9 };
  assert.deepEqual(await best(places, []), { top: "loved", place: 3 });
  assert.deepEqual(await best(places, ["unranked"]), { top: "lost", place: 9 });
  assert.deepEqual(await best({ ...places, reworks: 9 }, ["unranked"]), { top: "reworks", place: 9 });
  assert.deepEqual(await best({ ...places, reworks: 50, lost: null }, ["unranked"]), { top: "reworks", place: 50 });
  assert.equal(await best({ ...places, reworks: 51, lost: null }, ["unranked"]), null);
  assert.equal(await best({ reworks: null, loved: null, unranked: null, lost: null }, []), null);
  assert.equal(await best(null, []), null);
});

test("a player sent to the hall by a link lands in a top that has them", async () => {
  const home = (places, soon = ["unranked"]) => hall(`hall.homeOf(${JSON.stringify(places)}, "reworks", new Set(${JSON.stringify(soon)}))`);
  assert.deepEqual(await home({ reworks: 80, loved: null, unranked: null, lost: 2 }), { top: "reworks", place: 80 });
  assert.deepEqual(await home({ reworks: null, loved: 1, unranked: null, lost: 130 }), { top: "lost", place: 130 });
  assert.equal(await home({ reworks: null, loved: 1, unranked: null, lost: null }), null);
  assert.deepEqual(await home({ reworks: null, loved: 1, unranked: null, lost: null }, []), { top: "loved", place: 1 });
});

const row = (id, value, extra = {}) => ({
  username: `Player${id}`,
  user_id: id,
  place: id,
  global_rank: 1000 * id,
  scan_date: "2026-11-28T04:03:18Z",
  lost_scores_count: 237,
  total_pp_gain: 54.2,
  current_pp: 8479.2,
  potential_pp: 8533.4,
  verified: true,
  value,
  rough: false,
  ...extra,
});

const list = (top, rows, query = "") =>
  render(`${providers}
import HallList from "@/components/HallList";
import * as hall from "@/lib/hall";
export const html = page(<HallList rows={${JSON.stringify(rows)}} view={${view(top, query)}} />);`);

test("the reworks list shows what they took or gave and no check of lost plays", async () => {
  const html = await list(undefined, [row(1, -604.3, { rough: true }), row(2, 120)], "me=2");
  const text = textOf(html);
  assert.match(text, /≈ −604 pp/);
  assert.match(text, /\+120 pp/);
  assert.match(text, /Reworks/);
  assert.doesNotMatch(text, /On ranked maps/);
  assert.doesNotMatch(html, /verified/);
  assert.match(html, /aria-current="true"[^>]*href="\/u\/2"|href="\/u\/2"[^>]*aria-current="true"/);
  assert.match(html, /text-down[^"]*"[^>]*>\s*<?[^<]*≈ −604/);
  assert.match(html, /text-up[^"]*"[^>]*>\s*<?[^<]*\+120/);
});

test("the lost list keeps the count of lost plays and the check", async () => {
  const html = await list("lost", [row(1, 54.2)]);
  const text = textOf(html);
  assert.match(text, /−54\.2 pp/);
  assert.match(text, /On ranked maps/);
  assert.match(text, /237/);
  assert.match(html, /aria-label="verified\./);
});

test("the well-known players carry their world rank", async () => {
  assert.match(textOf(await list("lost", [row(1, 54.2)], "known=1")), /#1,000 in the world/);
  assert.doesNotMatch(textOf(await list("lost", [row(1, 54.2)])), /in the world/);
});

const tabs = (soon) =>
  render(`${providers}
import { HallTabs } from "@/components/HallList";
export const html = page(<HallTabs active="reworks" onChange={() => undefined} soon={new Set(${JSON.stringify(soon)})} />);`);

test("the four tops stand in their order, and what is not out yet says soon", async () => {
  const names = (html) => [...html.matchAll(/role="tab"[^>]*>(.*?)<\/button>/gs)].map((found) => found[1].replace(/<[^>]+>/g, "").trim());
  assert.deepEqual(names(await tabs(["unranked", "maps"])), ["Reworks", "Loved soon", "Unranked soon", "Lost"]);
  assert.deepEqual(names(await tabs(["maps"])), ["Reworks", "Loved", "Unranked", "Lost"]);
});

const pageAt = (path) =>
  render(`${providers}
import { Route, Routes } from "react-router-dom";
import Rankings from "@/pages/Rankings";
export const html = pageAt(${JSON.stringify(path)}, <Routes><Route path="/rankings/:top?" element={<Rankings />} /></Routes>);`);

test("the page names what the hall is and what each top counts", async () => {
  const reworks = textOf(await pageAt("/rankings"));
  assert.match(reworks, /Hall of Copium Who lost and who would gain the most pp/);
  assert.match(reworks, /Most lost Most gained/);
  assert.match(reworks, /Well-known/);
  assert.doesNotMatch(reworks, /Players Plays/);
  const lost = textOf(await pageAt("/rankings/lost"));
  assert.match(lost, /Players Plays/);
  assert.match(lost, /Well-known/);
  assert.doesNotMatch(lost, /Most gained/);
  assert.match(textOf(await pageAt("/rankings?known=1")), /global top 50 and a few legends/);
  const plays = textOf(await pageAt("/rankings/lost?view=plays"));
  assert.match(plays, /With replay/);
  assert.doesNotMatch(plays, /Well-known/);
});

const soon = async () => JSON.parse(await render(`import { SOON } from "@/lib/soon";\nexport const html = JSON.stringify([...SOON]);`));

test("Loved and Unranked are tops once they are out, and until then say what they will be", async () => {
  const waiting = (await soon()).includes("unranked");
  for (const [path, word] of [
    ["/rankings/loved", /Loved maps/],
    ["/rankings/unranked", /unranked maps/],
    ["/rankings/loved?view=plays", /Loved maps/],
  ]) {
    const html = await pageAt(path);
    const text = textOf(html);
    assert.match(text, word, path);
    assert.equal(/Soon/.test(text), waiting, path);
    assert.equal(/animate-pulse/.test(html), !waiting, path);
    assert.equal(/Players Plays/.test(text), !waiting, path);
    assert.equal(/Well-known/.test(text), !waiting && !path.includes("plays"), path);
    assert.doesNotMatch(text, /With replay|Most gained/, path);
  }
});

test("the plays of Loved and Unranked say what they are ranked by", async () => {
  if ((await soon()).includes("unranked")) {
    return;
  }
  assert.match(textOf(await pageAt("/rankings/loved?view=plays")), /plays on Loved maps worth the most pp/);
  assert.match(textOf(await pageAt("/rankings/unranked?view=plays")), /plays on unranked maps worth the most pp/);
});

test("equal plays of two players are two rows", async () => {
  const keys = JSON.parse(
    await render(`import { rowKey } from "@/components/ScoreTable";
const play = { beatmap_id: 5, score_time: "2020-01-01T00:00:00Z", pp: 300 };
export const html = JSON.stringify([rowKey({ ...play, user_id: 1 }, 0), rowKey({ ...play, user_id: 2 }, 1), rowKey({ ...play }, 2)]);`),
  );
  assert.equal(new Set(keys).size, 3);
});

test("a page past the end leads to the first one", async () => {
  const past = (page, rows, query = "") => hall(`hall.pastEnd(${view("lost", `page=${page}${query}`)}, ${rows})`);
  assert.equal(await past(9, 0), "/rankings/lost");
  assert.equal(await past(2, 0, "&view=plays&replay=1"), "/rankings/lost?view=plays&replay=1");
  assert.equal(await past(2, 3), null);
  assert.equal(await past(1, 0), null);
});
