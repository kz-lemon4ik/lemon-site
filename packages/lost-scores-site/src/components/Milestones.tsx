import { CircleDashed, Heart } from "lucide-react";
import { Fragment, createContext, useCallback, useContext, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Mods } from "@/components/Chips";
import FadeIn from "@/components/FadeIn";
import Hint from "@/components/Hint";
import Modes from "@/components/Modes";
import { ScoreDialog } from "@/components/ScoreMenu";
import SourceTicks from "@/components/SourceTicks";
import { lazerMark, withClassic, type History, type HistoryFirst } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";
import {
  accountRows,
  amountOf,
  approximateAt,
  cardNotes,
  coverOf,
  curveThrough,
  cutStars,
  firstEstimate,
  gapOf,
  hasLovedStars,
  hasStrictStars,
  hasUnrankedStars,
  historyNumbers,
  isPartial,
  lanesFrom,
  lanesOf,
  lazerBox,
  marksOf,
  nearestPoint,
  netOf,
  playsArea,
  roughChange,
  sheetOf,
  shownMonths,
  bestStarPlays,
  starsOf,
  tickStep,
  yearTicks,
  type AccountRow,
  type ShownHistory,
  type Mark,
  type NoteWords,
  type MilestoneCard,
  type MilestoneLane,
  type Ring,
  type Taken,
  type Sheet,
  type StarSources,
} from "@/lib/milestones";
import { useWidth } from "@/lib/width";

const PAD = { left: 50, right: 22, top: 30, bottom: 30 };

const MONTH_NAMED =
  /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/;

const FRAMES: Record<Ring, string> = {
  first: "border-acc",
  again: "border-meta",
  today: "border-hero",
};

function yearOf(unixS: number): number {
  return new Date(unixS * 1000).getUTCFullYear();
}

function inside(x: number, half: number, width: number): number {
  return Math.min(Math.max(x, half), width - half);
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

function ChartKey({ kind, label }: { kind: "line" | "plays" | "first" | "again"; label: string }) {
  const swatch = {
    line: "h-[3px] w-4 rounded-full bg-acc",
    plays: "h-2.5 w-4 rounded-sm bg-acc/30",
    first: "h-2.5 w-2.5 rounded-full bg-hero",
    again: "h-2.5 w-2.5 rounded-full border-2 border-hero",
  }[kind];
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={swatch} />
      {label}
    </span>
  );
}

type Open = (play: HistoryFirst, fair?: boolean) => (() => void) | null;

const OpenScore = createContext<(sheet: Sheet) => void>(() => undefined);

function sentence(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

function useNotes() {
  const t = useSection("profile");
  const f = useFormat();
  const words: NoteWords = {
    overweighted: t("milestones.overweighted"),
    deleted: t("milestones.deleted"),
    fromProfile: t("milestones.fromProfile"),
    fair: t("milestones.fair"),
    earlier: (time) => t("milestones.earlier", { day: f.day(time * 1000) }),
  };
  return (play: HistoryFirst, sheet: boolean, fair = false) => cardNotes(play, words, sheet, fair);
}

function useOpen(stars: boolean): Open {
  const notesOf = useNotes();
  const show = useContext(OpenScore);
  return (play, fair) => {
    const notes = notesOf(play, true, fair);
    const sheet = sheetOf(play, stars, notes ? [sentence(notes)] : []);
    return sheet && (() => show(sheet));
  };
}

function CornerMarks({ play, fair, open }: { play: HistoryFirst; fair: boolean; open: (() => void) | null }) {
  const t = useSection("profile");
  const overweighted = play.overweighted && sentence(t("milestones.overweighted"));
  const first = fair && sentence(t("milestones.fair"));
  const loved = play.details?.loved && sentence(t("milestones.lovedMap"));
  const unranked = play.details?.unranked && sentence(t("milestones.unrankedMap"));
  const mark = (name: string) => ({ role: "img", "aria-label": name, title: name, onClick: open ?? undefined });
  return (
    <span className={`absolute right-2.5 top-2 z-[2] flex gap-1 ${open ? "cursor-pointer" : ""}`}>
      {overweighted && (
        <span
          {...mark(overweighted)}
          className="h-[15px] w-[15px] bg-gold [mask:url(/weight.svg)_center/contain_no-repeat]"
        />
      )}
      {first && (
        <span
          {...mark(first)}
          className="h-[15px] w-[15px] bg-hero [mask:url(/feather.svg)_center/contain_no-repeat]"
        />
      )}
      {unranked && (
        <span {...mark(unranked)} className="text-meta">
          <CircleDashed aria-hidden size={15} strokeWidth={2.5} />
        </span>
      )}
      {loved && (
        <span {...mark(loved)} className="text-loved">
          <Heart aria-hidden size={15} fill="currentColor" />
        </span>
      )}
    </span>
  );
}

interface Spot {
  x: number;
  y: number;
  play: HistoryFirst;
}

function SpotCard({ spot, width, history }: { spot: Spot; width: number; history: History }) {
  const f = useFormat();
  const { play } = spot;
  const estimated = approximateAt(history.systems, play.time) ? "≈" : "";
  const room = Math.min(288, width);
  const below = spot.y < 110;
  return (
    <span
      className="pointer-events-none absolute z-10 flex items-center gap-3 rounded-xl bg-card p-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-divider"
      style={{
        width: room,
        left: Math.min(Math.max(spot.x - room / 2, 0), width - room),
        top: below ? spot.y + 16 : spot.y - 98,
      }}
    >
      {play.beatmapset_id > 0 && (
        <img
          src={coverOf(play.beatmapset_id)}
          alt=""
          className="h-14 w-14 shrink-0 rounded-[10px] object-cover brightness-[.85]"
        />
      )}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-semibold text-hero">{play.title}</span>
        <span className="block truncate text-xs text-muted">{play.version}</span>
        <span className="block text-xs tabular-nums text-meta">
          {f.day(play.time * 1000)} {f.clock(play.time * 1000)}
        </span>
        <span className="block text-sm font-semibold tabular-nums text-hero">
          {estimated}
          {f.whole(play.then)} <span className="font-normal text-meta">→</span> {f.whole(play.now)}
        </span>
      </span>
    </span>
  );
}

function Chart({
  history,
  firsts: reached,
  firstName,
  again: back,
}: {
  history: ShownHistory;
  firsts: HistoryFirst[];
  firstName: (milestone: number) => string;
  again: HistoryFirst[];
}) {
  const t = useSection("profile");
  const f = useFormat();
  const [box, width] = useWidth<HTMLDivElement>(960);
  const open = useOpen(false);
  const [hover, setHover] = useState<History["points"][number] | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const points = history.points;
  const start = points[0].time;
  const end = points[points.length - 1].time;
  const height = width < 560 ? 250 : 220;
  const left = width < 560 ? 40 : PAD.left;
  const right = width < 560 ? 12 : PAD.right;
  const months = shownMonths(history.playcounts ?? [], start, end);
  const busiest = Math.max(0, ...months.map((month) => month.count));
  const high = Math.max(100, busiest, ...points.map((point) => point.kept)) * 1.08;
  const x = (at: number) => left + ((at - start) / Math.max(end - start, 1)) * (width - left - right);
  const y = (pp: number) => PAD.top + (1 - pp / high) * (height - PAD.top - PAD.bottom);
  const curve = curveThrough(points.map((point) => [x(point.time), y(point.kept)]));
  const at = (time: number): [number, number] => [x(time), curve.yAt(x(time))];
  const dots = [...reached, ...back].map((play) => at(play.time));
  const floor = height - PAD.bottom;
  const lazerAt = history.first_lazer !== undefined && history.first_lazer >= start && history.first_lazer <= end ? x(history.first_lazer) : null;
  const lazerEarly = lazerMark(true, history.first_lazer ?? 0) === 2;
  const taken: Taken = { above: [], below: [], boxes: lazerAt === null ? [] : [lazerBox(lazerAt, floor)], dots, line: curve.yAt, end: width };
  const plays = playsArea(months, start, end, x, y);
  const firsts = marksOf(reached, firstName, 9, at, taken, floor, left);
  const again = marksOf(
    back,
    (milestone) => t("milestones.againMark", { milestone: String(milestone) }),
    8,
    at,
    taken,
    floor,
    left
  );
  const label = (mark: Mark, half: number, above: number, below: number) =>
    mark.side === "left"
      ? { x: mark.x - 8, y: mark.y + 4, textAnchor: "end" as const }
      : mark.side === "right"
      ? { x: mark.x + 8, y: mark.y + 4, textAnchor: "start" as const }
      : {
          x: inside(mark.x, half, width),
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
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    if (px < left || px > width - right) {
      setHover(null);
      return;
    }
    const share = (px - left) / (width - left - right);
    setHover(nearestPoint(points, start + share * (end - start)));
  };
  const leave = () => {
    setHover(null);
    setSpot(null);
  };
  const dot = (mark: Mark, plays: HistoryFirst[], filled: boolean) => {
    const play = plays.find((entry) => entry.time === mark.time && entry.milestone === mark.milestone);
    const shown = (
      <>
        <circle cx={mark.x} cy={mark.y} r={11} className="fill-transparent" />
        <circle
          cx={mark.x}
          cy={mark.y}
          r={5}
          className={filled ? "fill-hero" : "fill-row stroke-hero"}
          strokeWidth={filled ? 0 : 2.5}
        />
      </>
    );
    const enter = play ? () => setSpot({ x: mark.x, y: mark.y, play }) : undefined;
    const show = play && open(play);
    if (play && show) {
      return (
        <g
          role="button"
          tabIndex={0}
          aria-label={`${mark.milestone} pp: ${play.title} [${play.version}], ${f.day(play.time * 1000)}`}
          className="cursor-pointer"
          onClick={show}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              show();
            }
          }}
          onPointerEnter={enter}
          onPointerLeave={() => setSpot(null)}
          onFocus={enter}
          onBlur={() => setSpot(null)}
        >
          {shown}
        </g>
      );
    }
    return play && play.beatmap_id > 0 ? (
      <a
        href={`https://osu.ppy.sh/beatmaps/${play.beatmap_id}`}
        target="_blank"
        rel="noreferrer"
        aria-label={`${mark.milestone} pp: ${play.title} [${play.version}], ${f.day(play.time * 1000)}`}
        onPointerEnter={enter}
        onPointerLeave={() => setSpot(null)}
        onFocus={enter}
        onBlur={() => setSpot(null)}
      >
        {shown}
      </a>
    ) : (
      <g onPointerEnter={enter} onPointerLeave={() => setSpot(null)}>
        {shown}
      </g>
    );
  };
  const system = hover ? history.systems.find((entry) => entry.start === hover.time) : undefined;
  const hoverX = hover ? x(hover.time) : 0;
  return (
    <figure className="rounded-xl bg-row px-4 pb-2 pt-3">
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="text-sm font-medium text-lbl">{t("milestones.chart")}</span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-meta">
          <ChartKey kind="line" label={t("milestones.key.thatDay")} />
          {plays && <ChartKey kind="plays" label={t("milestones.key.plays")} />}
          {reached.length > 0 && <ChartKey kind="first" label={t(isPartial(history) ? "milestones.earliest" : "milestones.key.first")} />}
          {back.length > 0 && <ChartKey kind="again" label={t("milestones.key.again")} />}
        </span>
      </figcaption>
      <div
        ref={box}
        className="relative touch-pan-y"
        onPointerDown={follow}
        onPointerMove={follow}
        onPointerLeave={leave}
        onPointerCancel={leave}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          height={height}
          role="group"
          aria-label={t("milestones.chart")}
        >
          {ticks.map((value) => (
            <g key={value}>
              <line
                x1={left - 6}
                x2={width - right + 6}
                y1={y(value)}
                y2={y(value)}
                className="stroke-hero/[0.07]"
                strokeWidth={1}
              />
              <text
                x={left - 12}
                y={y(value) + 4}
                textAnchor="end"
                className="fill-meta text-[11px] tabular-nums"
              >
                {tick(value)}
              </text>
            </g>
          ))}
          {yearTicks(start, end, width - left - right).map((year) => (
            <text
              key={year}
              x={inside(x(Date.UTC(year, 0, 1) / 1000), 16, width)}
              y={height - 8}
              textAnchor="middle"
              className="fill-meta text-[12px] tabular-nums"
            >
              {year}
            </text>
          ))}
          {plays && <path d={plays} className="fill-acc/[0.16]" />}
          {hover && !spot && (
            <line
              x1={hoverX}
              x2={hoverX}
              y1={PAD.top}
              y2={floor}
              className="stroke-hero/25"
              strokeWidth={1}
            />
          )}
          <path
            d={curve.path}
            fill="none"
            className="stroke-acc"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          {hover && !spot && (
            <circle
              cx={hoverX}
              cy={curve.yAt(hoverX)}
              r={6}
              className="fill-acc stroke-row"
              strokeWidth={2}
            />
          )}
          {firsts.map((mark) => (
            <g key={`first-${mark.x}`}>
              {dot(mark, reached, true)}
              {mark.label && (
                <text
                  {...label(mark, 30, 12, 22)}
                  className="pointer-events-none fill-hero text-[13px] font-semibold tabular-nums"
                >
                  {mark.label}
                </text>
              )}
            </g>
          ))}
          {lazerAt !== null && history.first_lazer !== undefined && (
            <g>
              <title>{t("milestones.firstLazer", { day: f.day(history.first_lazer * 1000) })}</title>
              <line x1={lazerAt} x2={lazerAt} y1={PAD.top} y2={floor} className={lazerEarly ? "stroke-lazer/30" : "stroke-lazer/60"} strokeWidth={1.5} />
              <text x={lazerAt + 6} y={floor - 6} className={`fill-lazer text-[12px] font-semibold ${lazerEarly ? "opacity-50" : ""}`}>
                {t("milestones.lazerLabel")}
              </text>
            </g>
          )}
          {again.map((mark) => (
            <g key={`again-${mark.x}`}>
              {dot(mark, back, false)}
              {mark.label && (
                <text
                  {...label(mark, 45, 13, 23)}
                  className="pointer-events-none fill-lbl text-[12px] font-semibold"
                >
                  {mark.label}
                </text>
              )}
            </g>
          ))}
        </svg>
        {spot ? (
          <SpotCard spot={spot} width={width} history={history} />
        ) : (
          hover && (
            <span
              aria-hidden
              className="pointer-events-none absolute z-10 rounded-lg bg-card px-2.5 py-1.5 leading-tight shadow-[0_6px_20px_rgba(0,0,0,0.3)] ring-1 ring-divider"
              style={{
                top: Math.max(0, curve.yAt(hoverX) - 62),
                ...(hoverX > width / 2
                  ? { right: width - hoverX + 12 }
                  : { left: hoverX + 12 }),
              }}
            >
              <span className="block whitespace-nowrap text-xs text-meta">
                {f.day(hover.time * 1000)}
                {system && ` · ${system.name}`}
              </span>
              <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-hero">
                {approximateAt(history.systems, hover.time) ? "≈" : ""}
                {f.whole(hover.kept)} pp
              </span>
            </span>
          )
        )}
      </div>
    </figure>
  );
}

function Legend({ stars = false, partial = false }: { stars?: boolean; partial?: boolean }) {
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
          {ring === "first" && partial ? t("milestones.earliest") : t(`milestones.ring.${ring}` as const)}
        </span>
      ))}
      <span className="flex items-center gap-1">
        {t(stars ? "milestones.stars.formulaOf" : "milestones.formulaOf")}{" "}
        <b className="font-semibold text-hero">{t("milestones.thatDay")}</b>
        <span aria-hidden className="text-xs">
          →
        </span>
        <b className="font-semibold text-hero">{t("milestones.todayWord")}</b>
      </span>
    </div>
  );
}

function PlayCard({
  card,
  stars,
  systems,
  mixed,
}: {
  card: MilestoneCard;
  stars: boolean;
  systems: History["systems"];
  mixed: boolean;
}) {
  const t = useSection("profile");
  const f = useFormat();
  const { play, ring } = card;
  const below = stars ? cutStars(play.now) < play.milestone : play.now + 0.5 < play.milestone;
  const show = (value: number) => (stars ? cutStars(value).toFixed(2) : f.whole(value));
  const estimated = approximateAt(systems, play.time) ? "≈" : "";
  const notes = useNotes()(play, false, card.fair);
  const lazer = lazerMark(play.lazer, play.time, mixed);
  const early = lazer === 2 && !stars;
  const mods = withClassic(play.mods?.match(/.{2}/g) ?? [], lazer);
  const marks = [play.overweighted, card.fair, play.details?.unranked, play.details?.loved].filter(Boolean).length;
  const corner = { paddingRight: `${marks * 1.2}rem` };
  const open = useOpen(stars)(play, card.fair);
  const aside = { paddingRight: mods.length > 0 ? `${mods.length * 1.75}rem` : undefined };
  return (
    <li
      className={`relative flex min-w-0 items-center gap-3 rounded-xl bg-row p-2.5 transition-colors ${open ? "hover:bg-row-hover" : ""}`}
    >
      {open && (
        <button
          type="button"
          aria-label={`${play.title} [${play.version}]`}
          onClick={open}
          className="absolute inset-0 z-[1] cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-acc"
        />
      )}
      <span
        className={`h-14 w-14 shrink-0 overflow-hidden rounded-[10px] border-2 ${FRAMES[ring]}`}
      >
        {play.beatmapset_id > 0 ? (
          <img
            src={coverOf(play.beatmapset_id)}
            alt=""
            className="h-full w-full object-cover brightness-[.85]"
            loading="lazy"
          />
        ) : (
          <span className="block h-full w-full bg-acc/40" />
        )}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        {!open && play.beatmap_id > 0 ? (
          <a
            href={`https://osu.ppy.sh/beatmaps/${play.beatmap_id}`}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-sm font-semibold text-hero hover:underline"
            style={corner}
          >
            {play.title}
          </a>
        ) : (
          <span className="block truncate text-sm font-semibold text-hero" style={corner}>
            {play.title}
          </span>
        )}
        <span className="block truncate text-xs text-muted">{play.version}</span>
        <span className="block text-xs tabular-nums text-meta">
          {f.day(play.time * 1000)}{" "}
          <span className="pl-1 text-meta/70">{f.clock(play.time * 1000)}</span>
          {(ring === "again" || ring === "today") && (
            <span className="pl-1.5 font-semibold text-meta">{t(ring === "again" ? "milestones.againTag" : "milestones.todayTag")}</span>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-sm font-semibold tabular-nums">
          <span className="text-hero">
            {early ? "\u2014" : `${estimated}${show(play.then)}`}
          </span>
          <span aria-hidden className="text-xs font-normal text-meta">
            →
          </span>
          <span title={early ? t("milestones.lazerEarly") : undefined} className={`${below ? "text-down" : "text-hero"} ${early ? "opacity-50" : ""}`}>
            {show(play.now)}
          </span>
        </span>
        {notes && (
          <span className="block text-xs text-gold sm:truncate" style={aside}>
            {notes}
          </span>
        )}
      </span>
      <CornerMarks play={play} fair={!!card.fair} open={open} />
      {mods.length > 0 && (
        <span className="absolute bottom-2 right-2.5">
          <Mods mods={mods} small />
        </span>
      )}
    </li>
  );
}

function Stats({ history }: { history: ShownHistory }) {
  const t = useSection("profile");
  const f = useFormat();
  const numbers = historyNumbers(history);
  const net = numbers.reworks;
  const plain = Math.abs(net) < 0.5;
  const peakMark = numbers.peakEstimated ? "≈" : "";
  const stats = [
    {
      value: String(numbers.since),
      label: t("milestones.since"),
      tone: "text-hero",
    },
    ...(history.lazer_since !== undefined
      ? [
          {
            value: "osu!lazer",
            label: t("milestones.lazerSince", { month: f.month(history.lazer_since * 1000) }),
            tone: "text-lazer",
            hint: t("milestones.lazerSinceHint", { day: history.first_lazer !== undefined ? f.day(history.first_lazer * 1000) : "" }),
          },
        ]
      : []),
    {
      value: `${peakMark}${f.whole(numbers.peak)}`,
      label: t("milestones.peak"),
      tone: "text-hero",
    },
    {
      value: `${numbers.earnedEstimated ? "≈" : ""}${f.whole(numbers.earned)}`,
      label: t("milestones.earned"),
      tone: "text-up",
      hint: t("summary.earnedHint"),
    },
    {
      value: netOf(numbers, f.whole),
      label: t("milestones.fromReworks"),
      tone: plain ? "text-hero" : net < 0 ? "text-down" : "text-up",
    },
    {
      value: f.whole(numbers.now),
      label: t("milestones.ppNow"),
      tone: "text-hero",
      hint: t("milestones.ppNowHint"),
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-12">
      {stats.map((stat) => (
        <div key={stat.label} title={stat.hint} className="flex flex-col-reverse">
          <dt className="text-xs text-meta">{stat.label}</dt>
          <dd className={`text-2xl font-semibold tabular-nums ${stat.tone}`}>{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AccountView({ history }: { history: ShownHistory }) {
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
              <span className="grid w-16 shrink-0 place-items-center rounded-lg bg-bg py-2 text-lg font-semibold tabular-nums text-hero">
                {row.milestone / 1000}k
              </span>
              <span aria-hidden className="relative hidden h-6 flex-1 sm:block">
                <span className="absolute inset-x-0 top-1/2 h-px bg-hero/[0.06]" />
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
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-hero bg-row"
                    style={{ left: `${at(row.now)}%` }}
                  />
                )}
              </span>
              <span className="min-w-0 flex-1 leading-snug sm:w-[19rem] sm:flex-none">
                <span className="flex items-center gap-2 text-[13px] font-semibold tabular-nums text-hero">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-acc" />
                  {estimated(row.then)}
                  {moment(row.then)}
                </span>
                <span className="flex items-center gap-2 text-xs tabular-nums text-meta">
                  {row.now !== null && (
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-hero"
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
          {t(isPartial(history) ? "milestones.earliest" : "milestones.account.reached")}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-3 rounded-full border-[2.5px] border-hero" />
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
  mixed,
}: {
  lanes: MilestoneLane[];
  label: (milestone: number) => string;
  stars: boolean;
  systems: History["systems"];
  mixed: boolean;
}) {
  const t = useSection("profile");
  return (
    <ol className="space-y-2.5">
      {lanes.map((lane) => (
        <li key={lane.milestone} className="flex flex-col gap-2 sm:flex-row sm:gap-3">
          <span className="grid w-16 shrink-0 place-items-center rounded-lg bg-bg py-2 text-xl font-semibold tabular-nums text-hero">
            {lane.low === lane.milestone ? (
              label(lane.milestone)
            ) : (
              <span className="flex flex-col items-center leading-tight">
                <span>{label(lane.low)}</span>
                <span aria-hidden className="text-sm text-meta">–</span>
                <span>{label(lane.milestone)}</span>
              </span>
            )}
          </span>
          <ol className="grid flex-1 grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 lg:grid-cols-3">
            {lane.cards.map((card) => (
              <PlayCard
                key={`${card.ring}-${card.play.time}-${card.play.beatmap_id}`}
                card={card}
                stars={stars}
                systems={systems}
                mixed={mixed}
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

export function StarsView({ history }: { history: ShownHistory }) {
  const t = useSection("profile");
  const open = useOpen(true);
  const [picked, setPicked] = useState<(typeof STAR_KINDS)[number]>("pass");
  const [sources, setSources] = useState<StarSources>({ strict: false, loved: false, unranked: false });
  const stars = starsOf(history, sources);
  if (!stars) {
    return null;
  }
  const kinds = STAR_KINDS.filter(
    (kind) => stars.then[kind].length > 0 || stars.now[kind].length > 0
  );
  const kind = kinds.includes(picked) ? picked : kinds[0];
  const options = [
    { id: "strict" as const, label: t("milestones.stars.strict"), shown: hasStrictStars(history) },
    { id: "loved" as const, label: t("milestones.stars.withLoved"), shown: hasLovedStars(history) },
    { id: "unranked" as const, label: t("milestones.stars.withUnranked"), shown: hasUnrankedStars(history) },
  ].filter((option) => option.shown);
  const bests = bestStarPlays(history, sources);
  const best = STAR_KINDS.flatMap((entry) => {
    const found = bests[entry];
    return found ? [{ kind: entry, value: found.then, open: open(found, false) }] : [];
  });
  return (
    <section aria-label={t("milestones.stars.lanes")} className="space-y-5">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-12">
        {best.map((entry) => {
          const label = t(`milestones.stars.best.${entry.kind}` as const);
          const value = `${cutStars(entry.value).toFixed(2)}★`;
          return (
            <div key={entry.kind} className="flex flex-col-reverse">
              <dt className="text-xs text-meta">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums text-hero">
                {entry.open ? (
                  <button type="button" onClick={entry.open} aria-label={`${label} ${value}`} className="rounded-md transition-colors hover:text-acc focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc">
                    {value}
                  </button>
                ) : (
                  value
                )}
              </dd>
            </div>
          );
        })}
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
      {options.length > 0 && (
        <SourceTicks
          options={options}
          on={new Set(options.map((option) => option.id).filter((id) => sources[id]))}
          toggle={(id) => setSources({ ...sources, [id]: !sources[id] })}
        />
      )}
      <Legend stars partial={isPartial(history)} />
      {kind && (
        <Lanes
          lanes={lanesFrom(stars.then[kind], [], stars.now[kind], true)}
          label={(milestone) => `${milestone}★`}
          stars
          systems={history.systems}
          mixed={history.first_lazer !== undefined}
        />
      )}
    </section>
  );
}

export function Reworks({ history }: { history: ShownHistory }) {
  const t = useSection("profile");
  const f = useFormat();
  const reworks = [...history.reworks].sort((a, b) => b.time - a.time);
  const change = (rework: History["reworks"][number]) => rework.after - rework.before;
  const numbers = historyNumbers(history);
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
  const estimates = firstEstimate(rows.map((row) => row.system));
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
        {t(numbers.reworks < 0 ? "milestones.reworksTook" : "milestones.reworksGave", {
          pp: amountOf(numbers, f.whole),
        })}{" "}
        <Hint label={t("milestones.reworksAbout")} text={t("milestones.reworksHint")} />
      </h2>
      <p className="pt-0.5 text-[13px] text-meta">
        {reworks.length > 0 && t("milestones.reworksSummary", { helped, hurt })}
        {worst &&
          change(worst) <= -0.5 &&
          ` · ${t("milestones.reworksWorst", {
            worst: `${name(worst.system) || f.month(worst.time * 1000)} ${history.systems[worst.system - 1]?.approximate ? "≈" : ""}${signed(change(worst))}`,
          })}`}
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
        {rows.map(({ index, system, rework }, row) => {
          const shift = rework ? null : shiftOf(index);
          const value = rework ? change(rework) : (shift ?? 0);
          const early = !rework && shift !== null && Math.abs(shift) >= 0.5;
          const shown = rework !== null || early;
          const rough = shown && Math.abs(value) >= 0.5 && roughChange(history.systems, index);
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
          const line = (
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
                <span className="absolute -bottom-2 -top-2 left-1/2 w-px bg-hero/[0.12]" />
                {shown && Math.abs(value) >= 0.5 && (
                  <span
                    className={`absolute top-px h-3 rounded ${early ? "bg-hero/20" : value < 0 ? "bg-down/85" : "bg-up/85"}`}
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
          return row === estimates ? (
            <Fragment key={system.start}>
              <li className="px-4 pb-0.5 pt-2.5 text-xs text-meta">{t("milestones.estimates")}</li>
              {line}
            </Fragment>
          ) : (
            line
          );
        })}
      </ol>
    </section>
  );
}

type View = "plays" | "account" | "stars";

export default function Milestones({ history }: { history: ShownHistory }) {
  const t = useSection("profile");
  const f = useFormat();
  const [view, setView] = useState<View>("plays");
  const partial = isPartial(history);
  const lanes = lanesOf(history);
  const hasTotals = history.totals_then.length > 0;
  const hasAccount = hasTotals || history.reworks.length > 0;
  const starred = hasStars(history);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const opener = useRef<Element | null>(null);
  const openScore = useCallback((next: Sheet) => {
    opener.current = document.activeElement;
    setSheet(next);
  }, []);
  const shown: View =
    (view === "account" && hasAccount) || (view === "stars" && starred) ? view : "plays";
  return (
    <OpenScore.Provider value={openScore}>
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
        {partial && (
          <p className="text-sm text-gold">
            {history.restored
              ? t("milestones.restoredNote")
              : history.coverage?.late && history.coverage.first !== null
                ? t("milestones.startsLate", { month: f.month(history.coverage.first * 1000) })
                : t("milestones.someMissing")}
          </p>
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
                <Legend partial={partial} />
                <Lanes lanes={lanes} label={String} stars={false} systems={history.systems} mixed={history.first_lazer !== undefined} />
              </section>
            )}
            {shown === "stars" && <StarsView history={history} />}
            {shown === "account" && history.reworks.length > 0 && <Reworks history={history} />}
          </div>
        </FadeIn>
      </div>
      {sheet && (
        <ScoreDialog
          row={sheet.row}
          sheet={sheet}
          lost={false}
          onClosed={() => {
            setSheet(null);
            if (opener.current instanceof HTMLElement || opener.current instanceof SVGElement) {
              opener.current.focus();
            }
          }}
        />
      )}
    </OpenScore.Provider>
  );
}
