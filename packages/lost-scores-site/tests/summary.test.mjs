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

test("the summary tells rank, pp and peak, then reworks and lost pp", () => {
  const shown = summaryOf(page(history), format);
  assert.equal(shown.rank, "#18,114");
  assert.equal(shown.pp, "8,479");
  assert.equal(shown.peak, "≈8,629");
  assert.deepEqual(
    shown.items.map((item) => [item.key, item.value, item.tone]),
    [
      ["reworks", "≈−604", "text-down"],
      ["lost", "−54.2", "text-lost"],
    ],
  );
});

test("without a pp history only lost pp is told", () => {
  const shown = summaryOf({ ...page(null), summary_stats: { ...page(null).summary_stats, current_global_rank: 0 } }, format);
  assert.equal(shown.rank, null);
  assert.equal(shown.peak, null);
  assert.deepEqual(shown.items.map((item) => item.key), ["lost"]);
  assert.deepEqual(summaryOf(page({ ...history, points: history.points.slice(0, 1) }), format).items.length, 1);
});

test("a scan with Loved plays adds what they would give", () => {
  const withLoved = page(history);
  withLoved.summary_stats = { ...withLoved.summary_stats, unranked_gain: 220.5 };
  const items = summaryOf(withLoved, format).items;
  assert.deepEqual(items.map((item) => item.key), ["reworks", "unranked", "lost"]);
  assert.deepEqual([items[1].value, items[1].label, items[1].tone], ["+221", "summary.unranked", "text-acc"]);
  const without = page(history);
  without.summary_stats = { ...without.summary_stats, unranked_gain: null };
  assert.equal(summaryOf(without, format).items.length, 2);
});

test("numbers of a part of the replays are estimates", () => {
  const exact = { ...history, systems: [{ start: 0, name: "New", approximate: false }, { start: 1_600_000_000, name: "Newer", approximate: false }] };
  const values = (coverage) => {
    const shown = summaryOf({ ...page(exact), coverage }, format);
    return [shown.peak, ...shown.items.map((item) => item.value)];
  };
  assert.deepEqual(values({ kind: "full", first: 1, missing: 0, late: false }), ["8,629", "−604", "−54.2"]);
  assert.deepEqual(values({ kind: "partial", first: 1, missing: 0.4, late: true }), ["≈8,629", "≈−604", "−54.2"]);
  assert.deepEqual(values(null), ["8,629", "−604", "−54.2"]);
});

test("a player who lost nothing has no minus before the zero", () => {
  const lost = (delta_pp) => {
    const shown = page(history);
    shown.summary_stats = { ...shown.summary_stats, delta_pp };
    return summaryOf(shown, format).items.at(-1).value;
  };
  assert.deepEqual([lost(0), lost(0.04), lost(-3), lost(0.1)], ["0", "0", "0", "−0.1"]);
});
