import assert from "node:assert/strict";
import test from "node:test";
import { marksOf, nearestPoint, yearTicks } from "../src/lib/milestones.ts";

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
