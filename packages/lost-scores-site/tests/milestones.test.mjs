import assert from "node:assert/strict";
import test from "node:test";
import { amountOf, coverOf, firstEstimate, lanesFrom, marksOf, nearestPoint, netOf, roughChange, yearTicks } from "../src/lib/milestones.ts";

const DAY = 86_400;
const year = (value) => Date.UTC(value, 0, 1) / 1000;

test("the hover snaps to the nearest point of the line", () => {
  const points = [
    { time: 0, kept: 1 },
    { time: 10 * DAY, kept: 2 },
    { time: 11 * DAY, kept: 3 },
  ];
  assert.equal(nearestPoint(points, 4 * DAY), points[0]);
  assert.equal(nearestPoint(points, 6 * DAY), points[1]);
  assert.equal(nearestPoint(points, 99 * DAY), points[2]);
});

test("years keep their distance on a narrow chart", () => {
  const start = year(2016) + 40 * DAY;
  const end = year(2026) + 300 * DAY;
  assert.deepEqual(yearTicks(start, end, 1000), [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  const narrow = yearTicks(start, end, 290);
  assert.ok(narrow.length >= 3 && narrow.length <= 6, narrow.join());
  const apart = (290 * 365 * DAY * (narrow[1] - narrow[0])) / (end - start);
  assert.ok(apart >= 44, `${apart} px between the years`);
});

test("a mark of the chart tells which milestone it stands for", () => {
  const taken = { above: [], below: [], left: [] };
  const marks = marksOf(
    [
      { time: 5, milestone: 100 },
      { time: 5, milestone: 200 },
      { time: 50, milestone: 300 },
    ],
    String,
    9,
    (time) => [time * 10, 60],
    taken,
    200,
    0,
  );
  assert.deepEqual(
    marks.map(({ time, milestone, label }) => ({ time, milestone, label })),
    [
      { time: 5, milestone: 200, label: "200" },
      { time: 50, milestone: 300, label: "300" },
    ],
  );
});

test("covers are cut out of the wide card like in the program", () => {
  assert.equal(coverOf(342896), "https://assets.ppy.sh/beatmaps/342896/covers/card.jpg");
});

test("estimated formulas start under their own line", () => {
  const system = (start, approximate) => ({ start, approximate });
  assert.equal(firstEstimate([system(3, false), system(2, false), system(1, true), system(0, true)]), 2);
  assert.equal(firstEstimate([system(3, false), system(2, false)]), -1);
  assert.equal(firstEstimate([system(1, true), system(0, true)]), -1);
});

test("numbers that rest on estimated formulas are marked everywhere", () => {
  const whole = (value) => value.toFixed(0);
  const numbers = (reworks, reworksEstimated) => ({ reworks, reworksEstimated });
  assert.equal(netOf(numbers(-604.2, false), whole), "−604");
  assert.equal(netOf(numbers(-604.2, true), whole), "≈−604");
  assert.equal(netOf(numbers(12, true), whole), "≈+12");
  assert.equal(netOf(numbers(0.3, false), whole), "0");
  assert.equal(amountOf(numbers(-604.2, true), whole), "≈604");
  assert.equal(amountOf(numbers(12, false), whole), "12");
  const systems = [{ approximate: true }, { approximate: true }, { approximate: false }, { approximate: false }];
  assert.deepEqual([1, 2, 3].map((index) => roughChange(systems, index)), [true, true, false]);
});

test("a milestone from before the chart starts gets no mark on it", () => {
  const plays = [{ time: 2, milestone: 300 }, { time: 5, milestone: 400 }];
  const marks = marksOf(plays, String, 9, (time) => [time * 10, 60], { above: [], below: [], left: [] }, 200, 40);
  assert.deepEqual(marks.map((mark) => mark.milestone), [400]);
});

const played = (id, time, extra = {}) => ({
  milestone: 500,
  time,
  then: 503,
  now: 492,
  deleted: false,
  overweighted: false,
  title: `Song ${id}`,
  version: "Expert",
  beatmap_id: id,
  beatmapset_id: id,
  ...extra,
});

const overweighted = (without) => played(1, 1, { overweighted: true, details: { without } });

const shown = (first, again = [], now = []) =>
  lanesFrom([first], again, now)[0].cards.map(({ play, ring, fair }) => [play.title, ring, !!fair]);

test("the first play without overweighted maps stands in its place in time", () => {
  assert.deepEqual(shown(overweighted(played(2, 10)), [played(4, 20), played(3, 5)], [played(5, 1)]), [
    ["Song 1", "first", false],
    ["Song 3", "again", false],
    ["Song 2", "first", true],
    ["Song 4", "again", false],
    ["Song 5", "today", false],
  ]);
  assert.deepEqual(shown(played(1, 1)), [["Song 1", "first", false]]);
});

test("a first play without overweighted maps that is already there is only captioned", () => {
  assert.deepEqual(shown(overweighted(played(2, 10)), [played(3, 5), played(2, 10)]), [
    ["Song 1", "first", false],
    ["Song 3", "again", false],
    ["Song 2", "again", true],
  ]);
  assert.deepEqual(shown(overweighted(played(2, 10)), [], [played(2, 10)]), [
    ["Song 1", "first", false],
    ["Song 2", "today", true],
  ]);
});
