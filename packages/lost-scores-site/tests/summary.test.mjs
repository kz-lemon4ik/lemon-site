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

test("the summary tells the peak, what could be and the reworks", () => {
  const shown = summaryOf(page(history), format);
  assert.deepEqual(
    shown.map((item) => [item.key, item.value, item.tone]),
    [
      ["peak", "≈8,629", "text-up"],
      ["lost", "+54.2", "text-lost"],
      ["reworks", "≈−604", "text-down"],
    ],
  );
});

test("without a pp history only lost pp is told", () => {
  assert.deepEqual(summaryOf(page(null), format).map((item) => item.key), ["lost"]);
  assert.equal(summaryOf(page({ ...history, points: history.points.slice(0, 1) }), format).length, 1);
});

test("a scan with Loved plays adds what they would give between the peak and lost pp", () => {
  const withLoved = page(history);
  withLoved.summary_stats = { ...withLoved.summary_stats, unranked_gain: 220.5 };
  const items = summaryOf(withLoved, format);
  assert.deepEqual(items.map((item) => item.key), ["peak", "unranked", "lost", "reworks"]);
  assert.deepEqual([items[1].value, items[1].label, items[1].tone], ["+221", "summary.unranked", "text-acc"]);
  assert.deepEqual(items.map((item) => item.label), ["summary.peak", "summary.unranked", "summary.lost", "summary.reworks"]);
  const without = page(history);
  without.summary_stats = { ...without.summary_stats, unranked_gain: null };
  assert.equal(summaryOf(without, format).length, 3);
});

test("numbers of a part of the replays are estimates", () => {
  const exact = { ...history, systems: [{ start: 0, name: "New", approximate: false }, { start: 1_600_000_000, name: "Newer", approximate: false }] };
  const values = (coverage) => {
    const shown = summaryOf({ ...page(exact), coverage }, format);
    return ["peak", "reworks", "lost"].map((key) => shown.find((item) => item.key === key).value);
  };
  assert.deepEqual(values({ kind: "full", first: 1, missing: 0, late: false }), ["8,629", "−604", "+54.2"]);
  assert.deepEqual(values({ kind: "partial", first: 1, missing: 0.4, late: true }), ["≈8,629", "≈−604", "+54.2"]);
  assert.deepEqual(values(null), ["8,629", "−604", "+54.2"]);
});

test("a player who lost nothing has no plus before the zero", () => {
  const lost = (delta_pp) => {
    const shown = page(history);
    shown.summary_stats = { ...shown.summary_stats, delta_pp };
    return summaryOf(shown, format).find((item) => item.key === "lost").value;
  };
  assert.deepEqual([lost(0), lost(0.04), lost(-3), lost(0.1)], ["0", "0", "0", "+0.1"]);
});

test("every number of the player is named in one word", async () => {
  const { default: en } = await import("../src/locales/en.json", { with: { type: "json" } });
  assert.deepEqual(en.profile.summary, { peak: "peak", unranked: "unranked", lost: "lost", reworks: "reworks" });
  assert.deepEqual([en.profile.milestones.peak, en.profile.milestones.fromReworks], ["peak pp", "pp from reworks"]);
});
