import { useState } from "react";
import { Mods } from "@/components/Chips";
import FadeIn from "@/components/FadeIn";
import Modes from "@/components/Modes";
import type { History } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";
import {
  accountRows,
  approximateAt,
  curveThrough,
  cutStars,
  gapOf,
  historyNumbers,
  lanesFrom,
  lanesOf,
  marksOf,
  playsArea,
  shownMonths,
  tickStep,
  type AccountRow,
  type MilestoneCard,
  type MilestoneLane,
  type Reached,
  type Ring,
} from "@/lib/milestones";

const WIDTH = 960;
const HEIGHT = 220;
const PAD = { left: 50, right: 22, top: 30, bottom: 30 };

const MONTH_NAMED =
  /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/;

const FRAMES: Record<Ring, string> = {
  first: "border-acc",
  again: "border-meta",
  today: "border-white",
};

function yearOf(unixS: number): number {
  return new Date(unixS * 1000).getUTCFullYear();
}

function inside(x: number, half: number): number {
  return Math.min(Math.max(x, half), WIDTH - half);
}

type MovedMap = NonNullable<History["reworks"][number]["moved"]>[number];

function movedName(play: MovedMap, all: MovedMap[]): string {
  const namesakes = all.filter(
    (other) => other.title === play.title && other.version === play.version
  ).length;
  return namesakes > 1 && play.creator
    ? `${play.title} (${play.creator}) [${play.version}]`
    : `${play.title} [${play.version}]`;
}

function ChartKey({ kind, label }: { kind: "line" | "plays"; label: string }) {
  const swatch = {
    line: "h-[3px] rounded-full bg-acc",
    plays: "h-2.5 rounded-sm bg-acc/30",
  }[kind];
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`w-4 ${swatch}`} />
      {label}
    </span>
  );
}

function Chart({
  history,
  firsts: reached,
  firstName,
  again: back,
}: {
  history: History;
  firsts: Reached[];
  firstName: (milestone: number) => string;
  again: Reached[];
}) {
  const t = useSection("profile");
  const f = useFormat();
  const points = history.points;
  const start = points[0].time;
  const end = points[points.length - 1].time;
  const months = shownMonths(history.playcounts ?? [], start, end);
  const busiest = Math.max(0, ...months.map((month) => month.count));
  const high = Math.max(100, busiest, ...points.map((point) => point.kept)) * 1.08;
  const x = (at: number) =>
    PAD.left + ((at - start) / Math.max(end - start, 1)) * (WIDTH - PAD.left - PAD.right);
  const y = (pp: number) => PAD.top + (1 - pp / high) * (HEIGHT - PAD.top - PAD.bottom);
  const curve = curveThrough(points.map((point) => [x(point.time), y(point.kept)]));
  const at = (time: number): [number, number] => [x(time), curve.yAt(x(time))];
  const taken = { above: [], below: [], left: [] };
  const floor = HEIGHT - PAD.bottom;
  const plays = playsArea(months, start, end, x, y);
  const firsts = marksOf(reached, firstName, 9, at, taken, floor, PAD.left);
  const again = marksOf(
    back,
    (milestone) => t("milestones.againMark", { milestone }),
    8,
    at,
    taken,
    floor,
    PAD.left
  );
  const label = (mark: (typeof firsts)[number], half: number, above: number, below: number) =>
    mark.side === "left"
      ? { x: mark.x - 8, y: mark.y + 4, textAnchor: "end" as const }
      : {
          x: inside(mark.x, half),
          y: mark.side === "below" ? mark.y + below : mark.y - above,
          textAnchor: "middle" as const,
        };
  const step = tickStep(high);
  const ticks: number[] = [];
  for (let index = 1; index * step < high; index += 1) {
    ticks.push(index * step);
  }
  const tick = (value: number) => {
    if (value < 1000) {
      return f.whole(value);
    }
    const kilo = value / 1000;
    return Number.isInteger(kilo) ? `${kilo}k` : `${kilo.toFixed(1)}k`;
  };
  const years: number[] = [];
  for (let year = yearOf(start) + 1; year <= yearOf(end); year += 1) {
    years.push(year);
  }
  return (
    <figure className="rounded-xl bg-row px-4 pb-2 pt-3">
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="text-sm font-medium text-lbl">{t("milestones.chart")}</span>
        {plays && (
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-meta">
            <ChartKey kind="line" label={t("milestones.key.thatDay")} />
            <ChartKey kind="plays" label={t("milestones.key.plays")} />
          </span>
        )}
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={t("milestones.chart")}
      >
        {ticks.map((value) => (
          <g key={value}>
            <line
              x1={PAD.left - 6}
              x2={WIDTH - PAD.right + 6}
              y1={y(value)}
              y2={y(value)}
              className="stroke-white/[0.07]"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 12}
              y={y(value) + 4}
              textAnchor="end"
              className="fill-meta text-[11px] tabular-nums"
            >
              {tick(value)}
            </text>
          </g>
        ))}
        {years.map((year) => (
          <text
            key={year}
            x={x(Date.UTC(year, 0, 1) / 1000)}
            y={HEIGHT - 8}
            textAnchor="middle"
            className="fill-meta text-[12px] tabular-nums"
          >
            {year}
          </text>
        ))}
        {plays && <path d={plays} className="fill-acc/[0.16]" />}
        <path
          d={curve.path}
          fill="none"
          className="stroke-acc"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {firsts.map((mark) => (
          <g key={`first-${mark.x}`}>
            <circle cx={mark.x} cy={mark.y} r={5} className="fill-white" />
            {mark.label && (
              <text
                {...label(mark, 30, 12, 22)}
                className="fill-white text-[13px] font-semibold tabular-nums"
              >
                {mark.label}
              </text>
            )}
          </g>
        ))}
        {again.map((mark) => (
          <g key={`again-${mark.x}`}>
            <circle
              cx={mark.x}
              cy={mark.y}
              r={5}
              className="fill-row stroke-white"
              strokeWidth={2.5}
            />
            {mark.label && (
              <text {...label(mark, 45, 13, 23)} className="fill-lbl text-[12px] font-semibold">
                {mark.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </figure>
  );
}

function Legend({ stars = false }: { stars?: boolean }) {
  const t = useSection("profile");
  const rings = stars ? (["first", "today"] as const) : (["first", "again", "today"] as const);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-3 text-[13px] text-meta sm:pl-[76px]">
      {rings.map((ring) => (
        <span key={ring} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={`h-4 w-[22px] rounded-[4px] border-2 bg-gradient-to-br from-[#8a78c8] via-[#4a3f6e] to-[#2c2640] ${FRAMES[ring]}`}
          />
          {t(`milestones.ring.${ring}` as const)}
        </span>
      ))}
      <span className="flex items-center gap-1">
        {t(stars ? "milestones.stars.formulaOf" : "milestones.formulaOf")}{" "}
        <b className="font-semibold text-white">{t("milestones.thatDay")}</b>
        <span aria-hidden className="text-xs">
          →
        </span>
        <b className="font-semibold text-white">{t("milestones.todayWord")}</b>
      </span>
    </div>
  );
}

function PlayCard({
  card,
  stars,
  systems,
}: {
  card: MilestoneCard;
  stars: boolean;
  systems: History["systems"];
}) {
  const t = useSection("profile");
  const f = useFormat();
  const { play, ring } = card;
  const below = stars ? cutStars(play.now) < play.milestone : play.now + 0.5 < play.milestone;
  const show = (value: number) => (stars ? cutStars(value).toFixed(2) : f.whole(value));
  const estimated = approximateAt(systems, play.time) ? "≈" : "";
  const marks = [
    play.deleted && t("milestones.deleted"),
    play.overweighted && t("milestones.overweighted"),
    play.from_profile && t("milestones.fromProfile"),
    play.earlier && t("milestones.earlier", { day: f.day(play.earlier.time * 1000) }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="relative flex min-w-0 items-center gap-3 rounded-xl bg-row p-2.5">
      <span
        className={`h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border-2 ${FRAMES[ring]}`}
      >
        {play.beatmapset_id > 0 ? (
          <img
            src={`https://assets.ppy.sh/beatmaps/${play.beatmapset_id}/covers/list.jpg`}
            alt=""
            className="h-full w-full object-cover brightness-[.85]"
            loading="lazy"
          />
        ) : (
          <span className="block h-full w-full bg-acc/40" />
        )}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        {play.beatmap_id > 0 ? (
          <a
            href={`https://osu.ppy.sh/beatmaps/${play.beatmap_id}`}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-sm font-semibold text-white hover:underline"
          >
            {play.title}
          </a>
        ) : (
          <span className="block truncate text-sm font-semibold text-white">{play.title}</span>
        )}
        <span className="block truncate text-xs text-muted">{play.version}</span>
        <span className="block text-xs tabular-nums text-meta">
          {f.day(play.time * 1000)}{" "}
          <span className="pl-1 text-meta/70">{f.clock(play.time * 1000)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-sm font-semibold tabular-nums">
          <span className="text-white">
            {estimated}
            {show(play.then)}
          </span>
          <span aria-hidden className="text-xs font-normal text-meta">
            →
          </span>
          <span className={below ? "text-down" : "text-white"}>{show(play.now)}</span>
        </span>
        {marks && (
          <span
            className="block truncate text-xs text-gold"
            style={{ paddingRight: play.mods ? `${(play.mods.length / 2) * 1.75}rem` : undefined }}
          >
            {marks}
          </span>
        )}
      </span>
      {play.mods && (
        <span className="absolute bottom-2 right-2.5">
          <Mods mods={play.mods.match(/.{2}/g) ?? []} small />
        </span>
      )}
    </li>
  );
}

function Stats({ history }: { history: History }) {
  const t = useSection("profile");
  const f = useFormat();
  const numbers = historyNumbers(history);
  const net = numbers.reworks;
  const plain = Math.abs(net) < 0.5;
  const peakMark = numbers.peakEstimated ? "≈" : "";
  const netMark = numbers.reworksEstimated ? "≈" : "";
  const stats = [
    {
      value: String(numbers.since),
      label: t("milestones.since"),
      tone: "text-white",
    },
    {
      value: f.whole(numbers.now),
      label: t("milestones.ppNow"),
      tone: "text-white",
    },
    {
      value: `${peakMark}${f.whole(numbers.peak)}`,
      label: t("milestones.peak"),
      tone: "text-up",
    },
    {
      value: plain ? "0" : `${netMark}${net < 0 ? "−" : "+"}${f.whole(Math.abs(net))}`,
      label: t("milestones.fromReworks"),
      tone: plain ? "text-white" : net < 0 ? "text-down" : "text-up",
    },
  ];
  return (
    <dl className="flex flex-wrap gap-x-12 gap-y-3">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col-reverse">
          <dt className="text-xs text-meta">{stat.label}</dt>
          <dd className={`text-2xl font-semibold tabular-nums ${stat.tone}`}>{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AccountView({ history }: { history: History }) {
  const t = useSection("profile");
  const f = useFormat();
  const rows = accountRows(history);
  const points = history.points;
  const start = points[0].time;
  const end = points[points.length - 1].time;
  const at = (time: number) =>
    Math.min(Math.max((time - start) / Math.max(end - start, 1), 0), 1) * 100;
  const moment = (time: number) => `${f.day(time * 1000)} ${f.clock(time * 1000)}`;
  const estimated = (time: number) => (approximateAt(history.systems, time) ? "≈" : "");
  const gap = (row: AccountRow) => {
    if (row.now === null) {
      return t("milestones.account.notReached");
    }
    const found = gapOf(row.then, row.now);
    return found.kind === "same"
      ? t("milestones.account.same")
      : t(`milestones.account.${found.kind}${found.sooner ? "Sooner" : "Later"}` as const, {
          count: found.count,
        });
  };
  const first = yearOf(start);
  const last = yearOf(end);
  const every = last - first > 6 ? 2 : 1;
  const years: number[] = [];
  for (let year = first + 1; year <= last; year += 1) {
    if (year % every === 0) {
      years.push(year);
    }
  }
  return (
    <section aria-label={t("milestones.account.lanes")}>
      <div className="rounded-xl bg-row p-3">
        <ol className="space-y-1.5">
          {rows.map((row) => (
            <li key={row.milestone} className="flex items-center gap-3">
              <span className="grid w-16 shrink-0 place-items-center rounded-lg bg-bg py-2 text-lg font-semibold tabular-nums text-white">
                {row.milestone / 1000}k
              </span>
              <span aria-hidden className="relative hidden h-6 flex-1 sm:block">
                <span className="absolute inset-x-0 top-1/2 h-px bg-white/[0.06]" />
                {row.now !== null && (
                  <span
                    className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-meta/60"
                    style={{
                      left: `${Math.min(at(row.then), at(row.now))}%`,
                      width: `${Math.abs(at(row.now) - at(row.then))}%`,
                    }}
                  />
                )}
                <span
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-acc"
                  style={{ left: `${at(row.then)}%` }}
                />
                {row.now !== null && (
                  <span
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-white bg-row"
                    style={{ left: `${at(row.now)}%` }}
                  />
                )}
              </span>
              <span className="min-w-0 flex-1 leading-snug sm:w-[19rem] sm:flex-none">
                <span className="flex items-center gap-2 text-[13px] font-semibold tabular-nums text-white">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-acc" />
                  {estimated(row.then)}
                  {moment(row.then)}
                </span>
                <span className="flex items-center gap-2 text-xs tabular-nums text-meta">
                  {row.now !== null && (
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-white"
                    />
                  )}
                  <span className="truncate">
                    {row.now !== null ? `${moment(row.now)} · ${gap(row)}` : gap(row)}
                  </span>
                </span>
              </span>
            </li>
          ))}
        </ol>
        <div aria-hidden className="hidden gap-3 pt-1 sm:flex">
          <span className="w-16 shrink-0" />
          <span className="relative h-5 flex-1">
            {years.map((year) => (
              <span
                key={year}
                className="absolute -translate-x-1/2 text-xs tabular-nums text-meta"
                style={{ left: `${at(Date.UTC(year, 0, 1) / 1000)}%` }}
              >
                {year}
              </span>
            ))}
          </span>
          <span className="w-[19rem] shrink-0" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-3 text-[13px] text-meta sm:pl-[76px]">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-full bg-acc" />
          {t("milestones.account.reached")}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-full border-[2.5px] border-white" />
          {t("milestones.account.byToday")}
        </span>
      </div>
    </section>
  );
}

function Lanes({
  lanes,
  label,
  stars,
  systems,
}: {
  lanes: MilestoneLane[];
  label: (milestone: number) => string;
  stars: boolean;
  systems: History["systems"];
}) {
  const t = useSection("profile");
  return (
    <ol className="space-y-2.5">
      {lanes.map((lane) => (
        <li key={lane.milestone} className="flex flex-col gap-2 sm:flex-row sm:gap-3">
          <span className="grid w-16 shrink-0 place-items-center rounded-lg bg-bg py-2 text-xl font-semibold tabular-nums text-white">
            {label(lane.milestone)}
          </span>
          <ol className="grid flex-1 grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 lg:grid-cols-3">
            {lane.cards.map((card) => (
              <PlayCard
                key={`${card.ring}-${card.play.time}-${card.play.beatmap_id}`}
                card={card}
                stars={stars}
                systems={systems}
              />
            ))}
            {!lane.held && (
              <li className="flex items-center gap-3 rounded-xl bg-row p-2.5">
                <span
                  aria-hidden
                  className="h-14 w-14 shrink-0 rounded-[10px] border-2 border-meta/50"
                />
                <span className="text-sm font-semibold text-meta">{t("milestones.notHeld")}</span>
              </li>
            )}
          </ol>
        </li>
      ))}
    </ol>
  );
}

const STAR_KINDS = ["pass", "full_combo", "perfect"] as const;

function hasStars(history: History): boolean {
  const stars = history.stars;
  return (
    !!stars && STAR_KINDS.some((kind) => stars.then[kind].length > 0 || stars.now[kind].length > 0)
  );
}

function StarsView({ history }: { history: History }) {
  const t = useSection("profile");
  const [picked, setPicked] = useState<(typeof STAR_KINDS)[number]>("pass");
  const stars = history.stars;
  if (!stars) {
    return null;
  }
  const kinds = STAR_KINDS.filter(
    (kind) => stars.then[kind].length > 0 || stars.now[kind].length > 0
  );
  const kind = kinds.includes(picked) ? picked : kinds[0];
  const best = STAR_KINDS.map((entry) => ({
    kind: entry,
    value: Math.max(0, ...stars.then[entry].map((first) => first.then)),
  })).filter((entry) => entry.value > 0);
  return (
    <section aria-label={t("milestones.stars.lanes")} className="space-y-5">
      <dl className="flex flex-wrap gap-x-12 gap-y-3">
        {best.map((entry) => (
          <div key={entry.kind} className="flex flex-col-reverse">
            <dt className="text-xs text-meta">
              {t(`milestones.stars.best.${entry.kind}` as const)}
            </dt>
            <dd className="text-2xl font-semibold tabular-nums text-white">
              {cutStars(entry.value).toFixed(2)}★
            </dd>
          </div>
        ))}
      </dl>
      {kinds.length > 1 && (
        <Modes
          value={kind}
          onChange={setPicked}
          label={t("milestones.starKinds")}
          options={kinds.map((entry) => ({
            id: entry,
            label: t(`milestones.stars.kinds.${entry}` as const),
          }))}
        />
      )}
      {kind && (
        <Lanes
          lanes={lanesFrom(stars.then[kind], [], stars.now[kind])}
          label={(milestone) => `${milestone}★`}
          stars
          systems={history.systems}
        />
      )}
      <Legend stars />
    </section>
  );
}

function Reworks({ history }: { history: History }) {
  const t = useSection("profile");
  const f = useFormat();
  const reworks = [...history.reworks].sort((a, b) => b.time - a.time);
  const change = (rework: History["reworks"][number]) => rework.after - rework.before;
  const net = reworks.reduce((total, rework) => total + change(rework), 0);
  const formulas = history.formulas.length === history.systems.length ? history.formulas : null;
  const shiftOf = (index: number) =>
    formulas && index > 0 && !history.reworks.some((rework) => rework.system === index)
      ? formulas[index] - formulas[index - 1]
      : null;
  const biggest = Math.max(
    1,
    ...reworks.map((rework) => Math.abs(change(rework))),
    ...history.systems.map((_, index) => Math.abs(shiftOf(index) ?? 0))
  );
  const signed = (value: number) =>
    Math.abs(value) < 0.5 ? "0" : `${value < 0 ? "−" : "+"}${f.whole(Math.abs(value))}`;
  const tone = (value: number) =>
    Math.abs(value) < 0.5 ? "text-meta" : value < 0 ? "text-down" : "text-up";
  const name = (system: number) => {
    const known = history.systems[system]?.name ?? "";
    return MONTH_NAMED.test(known) ? "" : known;
  };
  const rows = history.systems
    .map((system, index) => ({
      index,
      system,
      rework: history.reworks.find((rework) => rework.system === index) ?? null,
    }))
    .sort((a, b) => b.system.start - a.system.start);
  const today = formulas ? formulas[formulas.length - 1] : 0;
  const best = formulas
    ? rows
        .filter((row) => !row.system.approximate)
        .reduce<
          number | null
        >((found, row) => (found === null || formulas[row.index] > formulas[found] ? row.index : found), null)
    : null;
  const worst = reworks.reduce(
    (found, rework) => (change(rework) < change(found) ? rework : found),
    reworks[0]
  );
  const helped = reworks.filter((rework) => change(rework) >= 0.5).length;
  const hurt = reworks.filter((rework) => change(rework) <= -0.5).length;
  const columns = formulas
    ? "sm:grid-cols-[minmax(0,17rem)_1fr_7.5rem]"
    : "sm:grid-cols-[minmax(0,17rem)_1fr]";
  const bestMore = formulas && best !== null ? formulas[best] - today : 0;
  const top = formulas && best !== null ? Math.max(formulas[best], today) : today;
  const estimatesHigher =
    formulas !== null &&
    history.systems.some((system, index) => system.approximate && formulas[index] - top >= 0.5);
  return (
    <section>
      <h2 className="text-base font-semibold text-lbl">
        {t(net < 0 ? "milestones.reworksTook" : "milestones.reworksGave", {
          pp: f.whole(Math.abs(net)),
        })}
      </h2>
      <p className="pt-0.5 text-[13px] text-meta">
        {worst &&
          t("milestones.reworksSummary", {
            helped,
            hurt,
            worst:
              `${f.month(worst.time * 1000)} ${name(worst.system)} ${signed(change(worst))}`.replace(
                /\s+/g,
                " "
              ),
          })}
        {formulas && best !== null && (
          <>
            <br />
            {bestMore >= 0.5
              ? t("milestones.bestFormula", {
                  name: history.systems[best]?.name ?? "",
                  month: f.month(history.systems[best].start * 1000),
                  pp: f.whole(formulas[best]),
                  more: f.whole(bestMore),
                })
              : t("milestones.bestToday", { pp: f.whole(today) })}
            {estimatesHigher && <> {t("milestones.estimatesLeftOut")}</>}
          </>
        )}
      </p>
      <div className={`hidden gap-3 px-4 pb-1.5 pt-3 text-xs text-faint sm:grid ${columns}`}>
        <span />
        <span className="text-center">{t("milestones.changeHead")}</span>
        {formulas && <span className="text-right">{t("milestones.playsHead")}</span>}
      </div>
      <ol className="space-y-1.5 pt-2 sm:pt-0">
        {rows.map(({ index, system, rework }) => {
          const shift = rework ? null : shiftOf(index);
          const value = rework ? change(rework) : (shift ?? 0);
          const early = !rework && shift !== null && Math.abs(shift) >= 0.5;
          const shown = rework !== null || early;
          const rough =
            early && (system.approximate || history.systems[index - 1]?.approximate === true);
          const text = shown ? `${rough ? "≈" : ""}${signed(value)}` : "";
          const color = early ? "font-normal text-meta" : `font-semibold ${tone(value)}`;
          const width = (Math.abs(value) / biggest) * 46;
          const moved = rework?.moved ?? [];
          const about = name(index);
          const note = rework
            ? ""
            : [
                t(early ? "milestones.earlierFormula" : "milestones.beforePlays"),
                (early ? rough : system.approximate) ? t("milestones.approximate") : "",
              ]
                .filter(Boolean)
                .join(" ");
          return (
            <li
              key={system.start}
              tabIndex={moved.length > 0 ? 0 : undefined}
              title={moved.length > 0 ? undefined : note || undefined}
              className={`group relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-lg bg-row px-4 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-acc ${columns} ${moved.length > 0 ? "cursor-help" : ""}`}
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold tabular-nums text-ink">
                  {f.month((rework?.time ?? system.start) * 1000)}
                </span>
                {about && <span className="text-meta"> · {about}</span>}
              </span>
              <span className={`text-right tabular-nums sm:hidden ${color}`}>{text}</span>
              <span aria-hidden className="relative hidden h-3.5 sm:block">
                <span className="absolute -bottom-2 -top-2 left-1/2 w-px bg-white/[0.12]" />
                {shown && Math.abs(value) >= 0.5 && (
                  <span
                    className={`absolute top-px h-3 rounded ${early ? "bg-white/20" : value < 0 ? "bg-down/85" : "bg-up/85"}`}
                    style={
                      value < 0
                        ? { right: "50%", width: `${width}%` }
                        : { left: "50%", width: `${width}%` }
                    }
                  />
                )}
                {shown && (
                  <span
                    className={`absolute -top-0.5 whitespace-nowrap text-[13px] tabular-nums ${color}`}
                    style={
                      value < 0
                        ? { right: `calc(50% + ${width}% + 8px)` }
                        : { left: `calc(50% + ${Math.abs(value) >= 0.5 ? width : 0}% + 8px)` }
                    }
                  >
                    {text}
                  </span>
                )}
              </span>
              {formulas && (
                <span
                  className={`text-right tabular-nums ${index === best && bestMore >= 0.5 ? "font-semibold text-up" : "text-meta"}`}
                >
                  {system.approximate && (
                    <span
                      className="pr-0.5 text-[11px] text-faint"
                      title={t("milestones.approximate")}
                    >
                      ≈
                    </span>
                  )}
                  {f.whole(formulas[index])} pp
                </span>
              )}
              {moved.length > 0 && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 hidden w-[min(34rem,90vw)] -translate-x-1/2 rounded-xl bg-bg px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.5)] group-hover:block group-focus-visible:block"
                >
                  {note && <span className="block pb-2 text-xs text-meta">{note}</span>}
                  <span className="block pb-1.5 text-xs font-semibold text-lbl">
                    {t("milestones.movedMost")}
                  </span>
                  {moved.map((play, number, all) => (
                    <span key={number} className="flex items-baseline gap-3 py-0.5 text-xs">
                      <span className="min-w-0 flex-1 truncate text-ink">
                        {movedName(play, all)}
                      </span>
                      <span className="shrink-0 tabular-nums text-meta">
                        {f.whole(play.before)} → {f.whole(play.after)}
                      </span>
                    </span>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

type View = "plays" | "account" | "stars";

export default function Milestones({ history }: { history: History }) {
  const t = useSection("profile");
  const [view, setView] = useState<View>("plays");
  const lanes = lanesOf(history);
  const hasTotals = history.totals_then.length > 0;
  const hasAccount = hasTotals || history.reworks.length > 0;
  const starred = hasStars(history);
  const shown: View =
    (view === "account" && hasAccount) || (view === "stars" && starred) ? view : "plays";
  return (
    <div className="space-y-5 pt-4">
      {(hasAccount || starred) && (
        <Modes
          value={shown}
          onChange={setView}
          label={t("milestones.views.label")}
          options={[
            { id: "plays" as const, label: t("milestones.views.plays") },
            ...(hasAccount
              ? [{ id: "account" as const, label: t("milestones.views.account") }]
              : []),
            ...(starred ? [{ id: "stars" as const, label: t("milestones.views.stars") }] : []),
          ]}
        />
      )}
      <FadeIn show={shown}>
        <div className="space-y-5">
          {shown === "plays" && history.points.length >= 2 && (
            <Chart
              history={history}
              firsts={history.firsts_then}
              firstName={String}
              again={history.regains ?? []}
            />
          )}
          {shown !== "stars" && history.points.length >= 2 && <Stats history={history} />}
          {shown === "account" && history.points.length >= 2 && hasTotals && (
            <AccountView history={history} />
          )}
          {shown === "account" && !hasTotals && (
            <p className="text-sm text-meta">{t("milestones.account.under")}</p>
          )}
          {shown === "plays" && lanes.length > 0 && (
            <section aria-label={t("milestones.lanes")}>
              <Lanes lanes={lanes} label={String} stars={false} systems={history.systems} />
              <Legend />
            </section>
          )}
          {shown === "stars" && <StarsView history={history} />}
          {shown === "account" && history.reworks.length > 0 && <Reworks history={history} />}
        </div>
      </FadeIn>
    </div>
  );
}
