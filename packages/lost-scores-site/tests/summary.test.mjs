import assert from "node:assert/strict";
import test from "node:test";
import { summaryOf } from "../src/lib/milestones.ts";

const format = {
  whole: (value) => Math.round(value).toLocaleString("en-US"),
  tenths: (value) => value.toFixed(1),
};

const page = (history) => ({
  summary_stats: { current_pp: 8479.2, potential_pp: 8533.4, delta_pp: 54.2, current_global_rank: 18114 },
  history,
});

const history = {
  first_play: 1_460_000_000,
  systems: [
    { start: 0, name: "Old", approximate: true },
    { start: 1_600_000_000, name: "New", approximate: false },
  ],
  points: [
    { time: 1_500_000_000, kept: 8629, all: 8629, today: 8629 },
    { time: 1_790_000_000, kept: 8479, all: 8479, today: 8479 },
  ],
  reworks: [{ system: 1, time: 1_600_000_000, before: 9083, after: 8479, moved: [] }],
};

test("the summary tells what was earned, the reworks and what osu! does not count", () => {
  const shown = summaryOf(page(history), format);
  assert.deepEqual(
    shown.map((item) => [item.key, item.value, item.tone]),
    [
      ["earned", "≈9,083", "text-up"],
      ["reworks", "≈−604", "text-down"],
      ["lost", "54.2", "text-acc"],
    ],
  );
  assert.deepEqual(shown.map((item) => item.apart), [false, false, true]);
});

test("without a pp history only lost pp is told", () => {
  assert.deepEqual(summaryOf(page(null), format).map((item) => item.apart), [false]);
  assert.deepEqual(summaryOf(page(null), format).map((item) => item.key), ["lost"]);
  assert.equal(summaryOf(page({ ...history, points: history.points.slice(0, 1) }), format).length, 1);
});

test("a scan with Loved plays adds what they would give before lost pp", () => {
  const withLoved = page(history);
  withLoved.summary_stats = { ...withLoved.summary_stats, unranked_gain: 220.5 };
  const items = summaryOf(withLoved, format);
  assert.deepEqual(items.map((item) => item.key), ["earned", "reworks", "unranked", "lost"]);
  assert.deepEqual([items[2].value, items[2].label, items[2].tone], ["+220.5", "summary.unranked", "text-acc"]);
  assert.deepEqual(items.map((item) => item.apart), [false, false, true, false]);
  assert.deepEqual(items.map((item) => item.hint ?? null), ["summary.earnedHint", null, "summary.unrankedHint", "summary.lostHint"]);
  assert.deepEqual(items.map((item) => item.label), ["summary.earned", "summary.reworks", "summary.unranked", "summary.lost"]);
  const without = page(history);
  without.summary_stats = { ...without.summary_stats, unranked_gain: null };
  assert.equal(summaryOf(without, format).length, 3);
});

test("numbers of a part of the replays are estimates", () => {
  const exact = { ...history, systems: [{ start: 0, name: "New", approximate: false }, { start: 1_600_000_000, name: "Newer", approximate: false }] };
  const values = (coverage) => {
    const shown = summaryOf({ ...page(exact), coverage }, format);
    return ["earned", "reworks", "lost"].map((key) => shown.find((item) => item.key === key).value);
  };
  assert.deepEqual(values({ kind: "full", first: 1, missing: 0, late: false }), ["9,083", "−604", "54.2"]);
  assert.deepEqual(values({ kind: "partial", first: 1, missing: 0.4, late: true }), ["≈9,083", "≈−604", "54.2"]);
  assert.deepEqual(values(null), ["9,083", "−604", "54.2"]);
});

test("lost pp has no sign", () => {
  const lost = (delta_pp) => {
    const shown = page(history);
    shown.summary_stats = { ...shown.summary_stats, delta_pp };
    return summaryOf(shown, format).find((item) => item.key === "lost").value;
  };
  assert.deepEqual([lost(0), lost(0.04), lost(-3), lost(0.1)], ["0", "0", "0", "0.1"]);
});

test("every number of the player is named and explained like on the program card", async () => {
  const { default: en } = await import("../src/locales/en.json", { with: { type: "json" } });
  assert.deepEqual(en.profile.summary, {
    earned: "earned",
    earnedHint: "What your plays brought, by the formulas of their day. Earned plus reworks is your pp now.",
    reworks: "reworks",
    unranked: "pp with Loved",
    lost: "pp lost",
    unrankedHint: "What your Loved plays would add to your pp if they counted, by today's formula. Unranked PP shows the other kinds too.",
    lostHint: "What your lost plays would add to your pp if osu! had kept them. Lost scores lists them.",
  });
  const { peak, earned, fromReworks, ppNow } = en.profile.milestones;
  assert.deepEqual([peak, earned, fromReworks, ppNow], ["peak pp", "pp earned", "pp from reworks", "pp now"]);
});

test("what was earned and the reworks always add up to the pp now", () => {
  const number = (text) => Number(text.replace(/[,+≈]/g, "").replace("−", "-"));
  for (const kept of [8479, 8479.4, 8479.5, 8479.6, 8478.49]) {
    for (const change of [-604, -604.4, -604.5, -604.6, 0.4, -0.4, 0.5, -0.5, 250.5]) {
      const shown = { ...history, points: [history.points[0], { ...history.points[1], kept }], reworks: [{ ...history.reworks[0], after: 9083 + change }] };
      const items = summaryOf(page(shown), format);
      const value = (key) => number(items.find((item) => item.key === key).value);
      assert.equal(value("earned") + value("reworks"), Math.round(kept), `${kept} ${change}`);
    }
  }
});
