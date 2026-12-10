import assert from "node:assert/strict";
import test from "node:test";
import { amountOf, coverOf, firstEstimate, lanesFrom, lazerBox, marksOf, nearestPoint, netOf, roughChange, yearTicks } from "../src/lib/milestones.ts";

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

const taken = (more = {}) => ({ above: [], below: [], boxes: [], dots: [], end: 1000, line: () => -100, ...more });

test("a mark of the chart tells which milestone it stands for", () => {
  const marks = marksOf(
    [
      { time: 5, milestone: 100 },
      { time: 5, milestone: 200 },
      { time: 50, milestone: 300 },
    ],
    String,
    9,
    (time) => [time * 10, 60],
    taken(),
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
  const marks = marksOf(plays, String, 9, (time) => [time * 10, 60], taken(), 200, 40);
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

test("a first play without overweighted maps that is already there is only marked", () => {
  assert.deepEqual(shown(overweighted(played(2, 10)), [played(3, 5), played(2, 10)]), [
    ["Song 1", "first", false],
    ["Song 3", "again", false],
    ["Song 2", "again", true],
  ]);
  assert.deepEqual(shown(overweighted(played(2, 10)), [], [played(2, 10)]), [
    ["Song 1", "first", false],
    ["Song 2", "first", true],
  ]);
});

test("a first play that is also today's first keeps the first ring", () => {
  assert.deepEqual(shown(played(1, 1), [], [played(1, 1)]), [["Song 1", "first", false]]);
});

const steep = { 1: [139, 270], 2: [162, 222], 3: [200, 222], 4: [221, 201], 5: [235, 167] };

test("a label of the chart keeps off the other dots and labels", () => {
  const at = (time) => steep[time];
  const plays = [3, 4, 5].map((time) => ({ time, milestone: time * 100 }));
  const place = (dots) => marksOf(plays, String, 9, at, taken({ dots }), 290, 40).map((mark) => [mark.label, mark.side]);
  assert.deepEqual(place(plays.map((play) => at(play.time))), [["300", "below"], ["400", "left"], ["500", "above"]]);
  assert.deepEqual(place([]), [["300", "left"], ["400", "below"], ["500", "above"]]);
  const ladder = { 1: [120, 250], 2: [128, 220], 3: [136, 190] };
  const steps = [1, 2, 3].map((time) => ({ time, milestone: time * 100 }));
  const line = (x) => 250 - (x - 120) * 3.75;
  const placed = marksOf(steps, String, 9, (time) => ladder[time], taken({ dots: Object.values(ladder), line }), 290, 40);
  assert.deepEqual(placed.map((mark) => [mark.label, mark.side]), [["100", "left"], ["200", "left"], ["300", "left"]]);
});

test("a label goes where the line does not cross it, if there is such a place", () => {
  const at = () => [200, 150];
  const place = (line, start = 40, more = {}) =>
    marksOf([{ time: 1, milestone: 300 }], String, 9, at, taken({ dots: [at()], line, ...more }), 290, start)[0];
  assert.equal(place(() => 110).side, "above");
  assert.equal(place(() => 134).side, "below");
  assert.equal(place(() => 126).side, "below");
  assert.equal(place(() => 124).side, "above");
  assert.equal(place((x) => 150 - (x - 200) * 2).side, "left");
  assert.equal(place((x) => 150 - (x - 200) * 2, 190).side, "right");
  assert.equal(place((x) => 150 - (x - 200) * 2, 190, { end: 220 }).side, "above");
});

test("a label the line crosses everywhere is still shown", () => {
  const at = () => [200, 150];
  const [mark] = marksOf([{ time: 1, milestone: 300 }], String, 9, at, taken({ dots: [at()], line: (x) => (Math.floor(x) % 3 === 0 ? 135 : Math.floor(x) % 3 === 1 ? 165 : 150) }), 290, 40);
  assert.deepEqual([mark.label, mark.side], ["300", "above"]);
});

test("a label with nowhere to go is left out, its dot stays", () => {
  const at = (time) => [100 + time, 100];
  const plays = [1, 2, 3, 4].map((time) => ({ time: time * 6, milestone: time * 100 }));
  const marks = marksOf(plays, String, 9, at, taken({ dots: plays.map((play) => at(play.time)) }), 290, 40);
  assert.deepEqual(marks.map((mark) => mark.label), ["100", "", "300", "400"]);
  assert.deepEqual(marks.map((mark) => mark.side), ["left", "above", "below", "above"]);
});

test("two labels of the chart never touch", () => {
  const dots = [[200, 150], [200, 160]];
  const line = (x) => (Math.floor(x / 2) % 2 === 0 ? 134 : 176);
  const plays = [1, 2].map((time) => ({ time, milestone: time * 100 }));
  const sides = marksOf(plays, String, 9, (time) => dots[time - 1], taken({ dots, line }), 290, 40).map((mark) => mark.side);
  assert.deepEqual(sides.sort(), ["left", "right"]);
});

test("a label that would lie on the lazer label of the chart goes to another side", () => {
  const floor = 214;
  const at = () => [300, floor - 30];
  const placed = (boxes) =>
    marksOf([{ time: 1, milestone: 500 }], (milestone) => `${milestone} again`, 8, at, { above: [[300, 60]], below: [], boxes, dots: [], line: () => 0, end: 900 }, floor, 50)[0].side;
  assert.equal(placed([]), "below");
  assert.notEqual(placed([lazerBox(300, floor)]), "below");
});
