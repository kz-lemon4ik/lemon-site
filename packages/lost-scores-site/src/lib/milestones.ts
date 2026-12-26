import type { Coverage, History, HistoryFirst, LostScore, ScanPage, StarFirsts } from "@/lib/api";

export type Ring = "first" | "again" | "today";

export interface MilestoneCard {
  play: HistoryFirst;
  ring: Ring;
  fair?: boolean;
}

export interface MilestoneLane {
  milestone: number;
  low: number;
  cards: MilestoneCard[];
  held: boolean;
}

function laneKey(lane: MilestoneLane, stars: boolean): string {
  const below = (now: number) => (stars ? cutStars(now) < lane.milestone : now + 0.5 < lane.milestone);
  return JSON.stringify([
    lane.held,
    lane.cards.map(({ play, ring, fair }) => [ring, !!fair, play.time, play.beatmap_id, play.title, play.then, play.now, play.mods ?? "", !!play.lazer, below(play.now)]),
  ]);
}

function merged(lanes: MilestoneLane[], stars: boolean): MilestoneLane[] {
  const out: MilestoneLane[] = [];
  for (const lane of lanes) {
    const last = out[out.length - 1];
    if (last && laneKey(last, stars) === laneKey(lane, stars)) {
      out[out.length - 1] = { ...last, low: lane.milestone };
    } else {
      out.push(lane);
    }
  }
  return out;
}

export interface Mark {
  x: number;
  y: number;
  time: number;
  milestone: number;
  label: string;
  side: "above" | "below" | "left" | "right";
}

export interface Taken {
  above: [number, number][];
  below: [number, number][];
  boxes: Box[];
  dots: [number, number][];
  line: (x: number) => number;
  end: number;
}

const LABEL_GAP = 6;
const LABEL_UNDER = 26;
const LABEL_ASIDE = 8;

function samePlay(a: HistoryFirst, b: HistoryFirst): boolean {
  return (
    a.beatmap_id === b.beatmap_id &&
    a.title === b.title &&
    a.version === b.version &&
    a.now === b.now
  );
}

export function coverOf(beatmapset: number): string {
  return `https://assets.ppy.sh/beatmaps/${beatmapset}/covers/card.jpg`;
}

export function firstEstimate(systems: { approximate: boolean }[]): number {
  const index = systems.findIndex((system) => system.approximate);
  return index > 0 ? index : -1;
}

export function lanesOf(history: History): MilestoneLane[] {
  return lanesFrom(history.firsts_then, history.regains ?? [], history.firsts_now);
}

export function lanesFrom(
  firstsThen: HistoryFirst[],
  regains: HistoryFirst[],
  firstsNow: HistoryFirst[],
  stars = false
): MilestoneLane[] {
  const milestones = [
    ...new Set([...firstsThen, ...regains, ...firstsNow].map((play) => play.milestone)),
  ].sort((a, b) => b - a);
  return merged(milestones.map((milestone) => {
    const first = firstsThen.find((play) => play.milestone === milestone);
    const again = regains
      .filter((play) => play.milestone === milestone)
      .sort((a, b) => a.time - b.time);
    const cards: MilestoneCard[] = [
      ...(first ? [{ play: first, ring: "first" as const }] : []),
      ...again.map((play) => ({ play, ring: "again" as const })),
    ];
    const fair = first?.details?.without;
    if (fair) {
      const known = cards.findIndex((card) => samePlay(card.play, fair));
      if (known >= 0) {
        cards[known] = { ...cards[known], fair: true };
      } else {
        const later = cards.findIndex((card, index) => index > 0 && card.play.time > fair.time);
        cards.splice(later > 0 ? later : cards.length, 0, { play: fair, ring: "first", fair: true });
      }
    }
    const today = firstsNow.find((play) => play.milestone === milestone);
    if (today) {
      const index = cards.map((card) => samePlay(card.play, today)).lastIndexOf(true);
      if (index >= 0) {
        if (cards[index].ring !== "first") {
          cards[index] = { ...cards[index], ring: "today" };
        }
      } else {
        cards.push({ play: today, ring: "today" });
      }
    }
    return { milestone, low: milestone, cards, held: today !== undefined };
  }), stars);
}

export interface NoteWords {
  overweighted: string;
  deleted: string;
  fromProfile: string;
  fair: string;
  earlier: (time: number) => string;
}

export function cardNotes(play: HistoryFirst, words: NoteWords, sheet: boolean, fair = false): string {
  return [
    play.deleted && words.deleted,
    sheet && play.overweighted && words.overweighted,
    play.from_profile && words.fromProfile,
    play.earlier && words.earlier(play.earlier.time),
    sheet && fair && words.fair,
  ]
    .filter(Boolean)
    .join(" · ");
}

export interface Sheet {
  row: LostScore;
  stars: boolean;
  then: number;
  now: number;
  combo: number;
  page: string | null;
  notes: string[];
}

export function sheetOf(play: HistoryFirst, stars: boolean, notes: string[]): Sheet | null {
  const details = play.details;
  if (!details) {
    return null;
  }
  return {
    row: {
      replay: null,
      pp: play.then,
      kept_pp: null,
      score: details.score,
      kept_score: null,
      beatmap_id: play.beatmap_id || null,
      beatmapset_id: play.beatmapset_id || null,
      artist: details.artist,
      title: play.title,
      creator: details.creator,
      version: play.version,
      mods: play.mods?.match(/.{2}/g) ?? [],
      accuracy: details.accuracy,
      count100: details.hits.n100,
      count50: details.hits.n50,
      countMiss: details.hits.misses,
      rank: details.grade,
      status: details.loved ? "loved" : null,
      score_time: new Date(play.time * 1000).toISOString(),
    },
    stars,
    then: play.then,
    now: play.now,
    combo: details.max_combo,
    page: details.score_page ?? null,
    notes,
  };
}

export function hasLovedStars(history: History): boolean {
  return !!history.stars?.then_loved && !!history.stars.now_loved;
}

export function hasUnrankedStars(history: History): boolean {
  return !!history.stars?.then_unranked && !!history.stars.now_unranked;
}

export function hasStrictStars(history: History): boolean {
  return [history.stars?.then_strict, history.stars?.now_strict].some(
    (side) => !!side && side.pass.length + side.full_combo.length + side.perfect.length > 0
  );
}

export interface StarSources {
  strict: boolean;
  loved: boolean;
  unranked: boolean;
}

interface StarSides {
  then: StarFirsts;
  now: StarFirsts;
}

function earliest(base: HistoryFirst[], joining: HistoryFirst[]): HistoryFirst[] {
  const reached = (first: HistoryFirst) =>
    base.some((known) => known.milestone >= first.milestone && known.time <= first.time);
  const found = new Map(base.map((first) => [first.milestone, first]));
  for (const first of joining.filter((first) => !reached(first))) {
    found.set(first.milestone, first);
  }
  return [...found.values()].sort((a, b) => a.milestone - b.milestone);
}

function joined(base: StarFirsts, joining: StarFirsts): StarFirsts {
  return {
    pass: earliest(base.pass, joining.pass),
    full_combo: earliest(base.full_combo, joining.full_combo),
    perfect: earliest(base.perfect, joining.perfect),
  };
}

function sidesOf(then?: StarFirsts, now?: StarFirsts): StarSides | null {
  return then && now ? { then, now } : null;
}

function countedStars(history: History, sources: StarSources): { plain: StarSides; loved: StarSides | null; unranked: StarSides | null } | null {
  const stars = history.stars;
  if (!stars) {
    return null;
  }
  const strict = sources.strict && hasStrictStars(history);
  const plain = (strict && sidesOf(stars.then_strict, stars.now_strict)) || stars;
  const loved = strict
    ? sidesOf(stars.then_loved_strict, stars.now_loved_strict)
    : sidesOf(stars.then_loved, stars.now_loved);
  const unranked = strict
    ? sidesOf(stars.then_unranked_strict, stars.now_unranked_strict)
    : sidesOf(stars.then_unranked, stars.now_unranked);
  return {
    plain: { then: plain.then, now: plain.now },
    loved: sources.loved ? loved : null,
    unranked: sources.unranked ? unranked : null,
  };
}

export function starsOf(history: History, sources: StarSources): StarSides | null {
  const counted = countedStars(history, sources);
  if (!counted) {
    return null;
  }
  const { plain, loved, unranked } = counted;
  const base = loved ?? plain;
  return unranked ? { then: joined(base.then, unranked.then), now: joined(base.now, unranked.now) } : base;
}

export function bestStarPlays(history: History, sources: StarSources): Partial<Record<keyof StarFirsts, HistoryFirst>> {
  const counted = countedStars(history, sources);
  const sides = counted ? [counted.plain, counted.loved, counted.unranked].flatMap((side) => (side ? [side.then, side.now] : [])) : [];
  const best = (kind: keyof StarFirsts) =>
    sides.flatMap((side) => side[kind]).reduce<HistoryFirst | undefined>((found, first) => (first.then > (found?.then ?? 0) ? first : found), undefined);
  return { pass: best("pass"), full_combo: best("full_combo"), perfect: best("perfect") };
}

export function bestStars(history: History, sources: StarSources): Partial<Record<keyof StarFirsts, number>> {
  const plays = bestStarPlays(history, sources);
  return { pass: plays.pass?.then, full_combo: plays.full_combo?.then, perfect: plays.perfect?.then };
}

export function cutStars(value: number): number {
  return Math.floor(value * 100 + 1e-9) / 100;
}

export function curveThrough(points: [number, number][]): {
  path: string;
  yAt: (x: number) => number;
} {
  const n = points.length;
  const slopes = points.slice(1).map(([x1, y1], index) => {
    const [x0, y0] = points[index];
    return x1 > x0 ? (y1 - y0) / (x1 - x0) : 0;
  });
  const tangents = new Array<number>(n).fill(0);
  if (n >= 2) {
    tangents[0] = slopes[0];
    tangents[n - 1] = slopes[n - 2];
    for (let index = 1; index < n - 1; index += 1) {
      const [before, after] = [slopes[index - 1], slopes[index]];
      tangents[index] = before * after <= 0 ? 0 : (before + after) / 2;
    }
    slopes.forEach((slope, index) => {
      if (slope === 0) {
        tangents[index] = 0;
        tangents[index + 1] = 0;
        return;
      }
      const a = tangents[index] / slope;
      const b = tangents[index + 1] / slope;
      const size = a * a + b * b;
      if (size > 9) {
        const scale = 3 / Math.sqrt(size);
        tangents[index] = scale * a * slope;
        tangents[index + 1] = scale * b * slope;
      }
    });
  }
  const path = points
    .map(([x, y], index) => {
      if (index === 0) {
        return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      const [x0, y0] = points[index - 1];
      const third = (x - x0) / 3;
      return `C ${(x0 + third).toFixed(1)} ${(y0 + tangents[index - 1] * third).toFixed(1)} ${(x - third).toFixed(1)} ${(y - tangents[index] * third).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const yAt = (x: number) => {
    const after = points.findIndex(([px]) => px >= x);
    if (after === -1) {
      return points[n - 1][1];
    }
    if (after === 0) {
      return points[0][1];
    }
    const [x0, y0] = points[after - 1];
    const [x1, y1] = points[after];
    const dx = x1 - x0;
    if (dx <= 0) {
      return y1;
    }
    const s = (x - x0) / dx;
    const [s2, s3] = [s * s, s * s * s];
    return (
      (2 * s3 - 3 * s2 + 1) * y0 +
      (s3 - 2 * s2 + s) * dx * tangents[after - 1] +
      (3 * s2 - 2 * s3) * y1 +
      (s3 - s2) * dx * tangents[after]
    );
  };
  return { path, yAt };
}

export function tickStep(high: number): number {
  const raw = high / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [5, 2, 1].map((times) => times * power).find((size) => size <= raw) ?? power;
}

export interface Reached {
  time: number;
  milestone: number;
}

type Box = [left: number, top: number, right: number, bottom: number];

export function lazerBox(x: number, floor: number): Box {
  return [x + 2, floor - 19, x + 66, floor - 2];
}

const LINE_STEP = 2;
const LINE_ROOM = 3;

const LABEL_HEIGHT = 11;
const DOT_ROOM = 8;

function labelBox(center: number, top: number, width: number): Box {
  return [center - width / 2, top, center + width / 2, top + LABEL_HEIGHT];
}

function overlap(a: Box, b: Box): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

function crossed([left, top, right, bottom]: Box, line: (x: number) => number): boolean {
  for (let x = left - LINE_ROOM; x <= right + LINE_ROOM; x += LINE_STEP) {
    const y = line(x);
    if (y > top - LINE_ROOM && y < bottom + LINE_ROOM) {
      return true;
    }
  }
  return false;
}

function clear(box: Box, taken: Taken): boolean {
  const dots = taken.dots.map(([x, y]): Box => [x - DOT_ROOM, y - DOT_ROOM, x + DOT_ROOM, y + DOT_ROOM]);
  const boxes = taken.boxes.map(([left, top, right, bottom]): Box => [left - LINE_ROOM, top - LINE_ROOM, right + LINE_ROOM, bottom + LINE_ROOM]);
  return [...boxes, ...dots].every((other) => !overlap(box, other));
}

export function marksOf(
  plays: Reached[],
  name: (milestone: number) => string,
  letter: number,
  at: (time: number) => [number, number],
  taken: Taken,
  floor: number,
  start: number
): Mark[] {
  const moments = new Set<number>();
  const marks: Mark[] = [];
  for (const play of [...plays].sort((a, b) => b.milestone - a.milestone)) {
    if (moments.has(play.time)) {
      continue;
    }
    moments.add(play.time);
    const [x, y] = at(play.time);
    if (x < start) {
      continue;
    }
    const text = name(play.milestone);
    const mark = { x, y, time: play.time, milestone: play.milestone };
    const width = letter * text.length;
    const fits = (side: [number, number][]) =>
      side.every(([other, size]) => Math.abs(other - x) >= (size + width) / 2 + LABEL_GAP);
    const aside = LABEL_ASIDE + width / 2;
    const places: { side: Mark["side"]; box: Box; room: boolean }[] = [
      { side: "above", box: labelBox(x, y - 22, width), room: fits(taken.above) },
      { side: "below", box: labelBox(x, y + 12, width), room: y + LABEL_UNDER <= floor && fits(taken.below) },
      { side: "left", box: labelBox(x - aside, y - 6, width), room: x - LABEL_ASIDE - width >= start },
      { side: "right", box: labelBox(x + aside, y - 6, width), room: x + LABEL_ASIDE + width <= taken.end },
    ];
    const free = places.filter(({ box, room }) => room && clear(box, taken));
    const place = free.find(({ box }) => !crossed(box, taken.line)) ?? free[0];
    if (place) {
      taken.boxes.push(place.box);
      if (place.side === "above" || place.side === "below") {
        taken[place.side].push([x, width]);
      }
      marks.push({ ...mark, label: text, side: place.side });
    } else {
      marks.push({ ...mark, label: "", side: "above" });
    }
  }
  return marks.sort((a, b) => a.x - b.x);
}

const YEAR_S = 365.25 * 86_400;
const YEAR_ROOM = 44;

export function yearTicks(start: number, end: number, room: number): number[] {
  const first = new Date(start * 1000).getUTCFullYear() + 1;
  const last = new Date(end * 1000).getUTCFullYear();
  const each = (YEAR_S / Math.max(end - start, 1)) * room;
  const step = Math.max(1, Math.ceil(YEAR_ROOM / Math.max(each, 1)));
  const years: number[] = [];
  for (let year = first; year <= last; year += step) {
    years.push(year);
  }
  return years;
}

export function nearestPoint<T extends { time: number }>(points: T[], time: number): T {
  return points.reduce(
    (best, point) => (Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best),
    points[0]
  );
}

const MONTH_S = 31 * 86_400;
const MONTH_MIDDLE_S = 15 * 86_400;

export function shownMonths(months: { time: number; count: number }[], start: number, end: number) {
  return months.filter((month) => month.time + MONTH_S > start && month.time <= end);
}

export function playsArea(
  months: { time: number; count: number }[],
  start: number,
  end: number,
  x: (time: number) => number,
  y: (count: number) => number
): string | null {
  if (!months.some((month) => month.count > 0)) {
    return null;
  }
  const floor = y(0);
  const spots = months.map((month): [number, number] => [
    x(Math.min(Math.max(month.time + MONTH_MIDDLE_S, start), end)),
    y(month.count),
  ]);
  return `${curveThrough(spots).path} L ${spots[spots.length - 1][0].toFixed(1)} ${floor.toFixed(1)} L ${spots[0][0].toFixed(1)} ${floor.toFixed(1)} Z`;
}

export interface AccountRow {
  milestone: number;
  then: number;
  now: number | null;
}

export function approximateAt(systems: History["systems"], time: number): boolean {
  let found = systems[0];
  for (const system of systems) {
    if (time >= system.start) {
      found = system;
    }
  }
  return found?.approximate === true;
}

export function reworksEstimated(history: History): boolean {
  return history.reworks.some(
    (rework) =>
      Math.abs(rework.after - rework.before) >= 0.5 &&
      history.systems[rework.system - 1]?.approximate === true
  );
}

export interface HistoryNumbers {
  since: number;
  now: number;
  peak: number;
  peakEstimated: boolean;
  reworks: number;
  reworksEstimated: boolean;
  earned: number;
  earnedEstimated: boolean;
}

export type ShownHistory = History & { coverage?: Coverage | null; restored?: boolean };

export function restoredHistory(page: Pick<ScanPage, "restored_history">): ShownHistory | null {
  const history = shownHistory({ history: page.restored_history });
  return history && { ...history, restored: true };
}

export function shownHistory(page: Pick<ScanPage, "history" | "coverage">): ShownHistory | null {
  const history = page.history;
  return history && history.points.length > 1 ? { ...history, coverage: page.coverage ?? null } : null;
}

export function isPartial(history: ShownHistory): boolean {
  return history.restored === true || history.coverage?.kind === "partial";
}

export function historyNumbers(history: ShownHistory): HistoryNumbers {
  const partial = isPartial(history);
  const points = history.points;
  const peak = points.reduce((best, point) => (point.kept > best.kept ? point : best), points[0]);
  const reworks = history.reworks.reduce((total, rework) => total + rework.after - rework.before, 0);
  const estimated = partial || reworksEstimated(history);
  const now = points[points.length - 1].kept;
  return {
    since: new Date(((partial ? history.playcounts?.[0]?.time : null) ?? history.first_play ?? points[0].time) * 1000).getUTCFullYear(),
    now,
    peak: peak.kept,
    peakEstimated: partial || approximateAt(history.systems, peak.time),
    reworks,
    reworksEstimated: Math.abs(reworks) >= 0.5 && estimated,
    earned: Math.round(now) - Math.sign(reworks) * Math.round(Math.abs(reworks)),
    earnedEstimated: estimated,
  };
}

type Net = Pick<HistoryNumbers, "reworks" | "reworksEstimated">;
type Whole = (value: number) => string;

export function amountOf(numbers: Net, whole: Whole): string {
  return `${numbers.reworksEstimated ? "≈" : ""}${whole(Math.abs(numbers.reworks))}`;
}

export function netOf(numbers: Net, whole: Whole): string {
  if (Math.abs(numbers.reworks) < 0.5) {
    return "0";
  }
  return `${numbers.reworksEstimated ? "≈" : ""}${numbers.reworks < 0 ? "−" : "+"}${whole(Math.abs(numbers.reworks))}`;
}

export function roughChange(systems: { approximate: boolean }[], index: number): boolean {
  return systems[index]?.approximate === true || systems[index - 1]?.approximate === true;
}

export function accountRows(history: History): AccountRow[] {
  return [...history.totals_then]
    .sort((a, b) => b.milestone - a.milestone)
    .map((then) => ({
      milestone: then.milestone,
      then: then.time,
      now: history.totals_now.find((now) => now.milestone === then.milestone)?.time ?? null,
    }));
}

export type Gap =
  | { kind: "same" }
  | { kind: "days" | "hours" | "minutes"; count: number; sooner: boolean };

export function gapOf(then: number, now: number): Gap {
  const apart = Math.abs(then - now);
  if (apart === 0) {
    return { kind: "same" };
  }
  const sooner = now < then;
  if (apart >= 86_400) {
    return { kind: "days", count: Math.floor(apart / 86_400), sooner };
  }
  if (apart >= 3_600) {
    return { kind: "hours", count: Math.floor(apart / 3_600), sooner };
  }
  return { kind: "minutes", count: Math.max(1, Math.floor(apart / 60)), sooner };
}

export interface SummaryItem {
  key: "earned" | "reworks" | "unranked" | "lost";
  label: "summary.earned" | "summary.reworks" | "summary.unranked" | "summary.lost";
  value: string;
  tone: string;
  apart: boolean;
  hint?: "summary.earnedHint" | "summary.unrankedHint" | "summary.lostHint";
}

interface Numbers {
  whole: (value: number) => string;
  tenths: (value: number) => string;
}

export function summaryOf(page: Pick<ScanPage, "summary_stats" | "history" | "coverage">, f: Numbers): SummaryItem[] {
  const stats = page.summary_stats;
  const history = shownHistory(page);
  const numbers = history && historyNumbers(history);
  const loved = stats.unranked_gain;
  const items: SummaryItem[] = [];
  if (numbers) {
    const plain = Math.abs(numbers.reworks) < 0.5;
    items.push(
      {
        key: "earned",
        label: "summary.earned",
        value: `${numbers.earnedEstimated ? "≈" : ""}${f.whole(numbers.earned)}`,
        tone: "text-up",
        apart: false,
        hint: "summary.earnedHint",
      },
      {
        key: "reworks",
        label: "summary.reworks",
        value: netOf(numbers, f.whole),
        tone: plain ? "text-hero" : numbers.reworks < 0 ? "text-down" : "text-up",
        apart: false,
      }
    );
  }
  if (typeof loved === "number" && Number.isFinite(loved)) {
    items.push({
      key: "unranked",
      label: "summary.unranked",
      value: `${loved < 0 ? "−" : "+"}${f.tenths(Math.abs(loved))}`,
      tone: "text-acc",
      apart: !!numbers,
      hint: "summary.unrankedHint",
    });
  }
  items.push({
    key: "lost",
    label: "summary.lost",
    value: stats.delta_pp < 0.05 ? "0" : f.tenths(stats.delta_pp),
    tone: "text-acc",
    apart: !!numbers && items[items.length - 1].key !== "unranked",
    hint: "summary.lostHint",
  });
  return items;
}
