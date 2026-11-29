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

test("the summary tells rank and pp, then lost pp, reworks and peak", () => {
  const shown = summaryOf(page(history), format);
  assert.equal(shown.rank, "#18,114");
  assert.equal(shown.pp, "8,479");
  assert.deepEqual(
    shown.items.map((item) => [item.key, item.value, item.tone]),
    [
      ["lost", "54.2", "text-lost"],
      ["reworks", "≈−604", "text-down"],
      ["peak", "≈8,629", "text-up"],
    ],
  );
});

test("without a pp history only lost pp is told", () => {
  const shown = summaryOf({ ...page(null), summary_stats: { ...page(null).summary_stats, current_global_rank: 0 } }, format);
  assert.equal(shown.rank, null);
  assert.deepEqual(shown.items.map((item) => item.key), ["lost"]);
  assert.deepEqual(summaryOf(page({ ...history, points: history.points.slice(0, 1) }), format).items.length, 1);
});

test("a scan with Loved plays adds what they would give", () => {
  const withLoved = page(history);
  withLoved.summary_stats = { ...withLoved.summary_stats, unranked_gain: 220.5 };
  const items = summaryOf(withLoved, format).items;
  assert.deepEqual(items.map((item) => item.key), ["lost", "reworks", "peak", "unranked"]);
  assert.deepEqual([items[3].value, items[3].label, items[3].tone], ["+221", "summary.unranked", "text-acc"]);
  const without = page(history);
  without.summary_stats = { ...without.summary_stats, unranked_gain: null };
  assert.equal(summaryOf(without, format).items.length, 3);
});

test("numbers of a part of the replays are estimates", () => {
  const exact = { ...history, systems: [{ start: 0, name: "New", approximate: false }, { start: 1_600_000_000, name: "Newer", approximate: false }] };
  const values = (coverage) => summaryOf({ ...page(exact), coverage }, format).items.map((item) => item.value);
  assert.deepEqual(values({ kind: "full", first: 1, missing: 0, late: false }), ["54.2", "−604", "8,629"]);
  assert.deepEqual(values({ kind: "partial", first: 1, missing: 0.4, late: true }), ["54.2", "≈−604", "≈8,629"]);
  assert.deepEqual(values(null), ["54.2", "−604", "8,629"]);
});
