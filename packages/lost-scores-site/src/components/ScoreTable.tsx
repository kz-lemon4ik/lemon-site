import { motion } from "framer-motion";
import { TrendingDown } from "lucide-react";
import { useRef, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import Avatar from "@/components/Avatar";
import { Grade, MOD_WIDTH, MapLink, Mods, StatusIcon } from "@/components/Chips";
import MobileScore from "@/components/MobileScore";
import ScoreMenu, { type MenuHandle } from "@/components/ScoreMenu";
import { countedNow, countedPp, lazerMark, lostGap, mapUrl, withClassic, type LostScore, type PlayRow, type PotentialRow } from "@/lib/api";
import { useMotion } from "@/lib/motion";
import { useFormat, type Format } from "@/lib/format";
import { useSection, type Words } from "@/lib/i18n";

type Text = Words<"table">;

export type Kind = "lost" | "potential" | "plays";

const GRID: Record<Kind, string> = {
  lost: "grid-cols-[1.75rem_18px_48px_minmax(0,1fr)_var(--mods)_64px_6.5rem]",
  potential: "grid-cols-[1.75rem_18px_48px_minmax(0,1fr)_var(--mods)_64px_6.5rem]",
  plays: "grid-cols-[18px_48px_minmax(0,1fr)_var(--mods)_64px_6.5rem] lg:grid-cols-[18px_48px_minmax(0,1fr)_170px_var(--mods)_64px_6.5rem]",
};

function PpBox({ pp, lost, children, hint, dim = false }: { pp: number | null; lost: boolean; children?: ReactNode; hint?: string; dim?: boolean }) {
  return (
    <span title={hint} className="flex flex-col items-center justify-center self-stretch rounded-md bg-ppbox px-1 py-1.5">
      <span className={`text-lg font-semibold leading-tight tabular-nums ${lost ? "text-lost" : "text-lbl"} ${dim ? "opacity-50" : ""}`}>
        {pp !== null ? Math.round(pp) : "–"}
        <span className={`ml-0.5 text-xs font-normal ${lost ? "text-lost" : "text-muted"}`}>pp</span>
      </span>
      {children}
    </span>
  );
}

function keptText(score: Pick<LostScore, "kept_pp" | "counted_pp">, t: Text, f: Format): string | null {
  const counted = countedPp(score);
  if (counted === null) {
    return null;
  }
  return t(countedNow(score) ? "countedPp" : "keptPp", { pp: `${f.tenths(counted)} pp` });
}

function Gap({ score, lost = false, hint, t, f }: { score: LostScore; lost?: boolean; hint?: string; t: Text; f: Format }) {
  const gap = lostGap(score);
  const loved = score.status === "loved" ? t("lovedLoss") : "";
  const about = [hint, keptText(score, t, f), loved].filter(Boolean).join(" · ");
  return (
    <PpBox pp={score.pp} lost={lost} hint={about || undefined}>
      {gap !== null && gap > 0 && (
        <span title={t("lostOnMap", { pp: `${f.tenths(gap)} pp` })} className="flex items-center gap-1 text-xs font-medium tabular-nums text-down">
          <TrendingDown aria-hidden size={12} />−{f.tenths(gap)} pp
        </span>
      )}
    </PpBox>
  );
}

function Loss({ gap, t, f }: { gap: number; t: Text; f: Format }) {
  return (
    <span title={t("lostOnMap", { pp: `${f.tenths(gap)} pp` })} className="flex items-center gap-1 font-medium text-down">
      <TrendingDown aria-hidden size={14} />−{f.tenths(gap)} pp
    </span>
  );
}

function PlayerCell({ row }: { row: PlayRow }) {
  return (
    <Link to={`/u/${row.user_id}`} className="hidden min-w-0 items-center gap-2 text-sm text-lbl hover:underline lg:flex">
      <Avatar id={row.user_id} name={row.username} size={26} />
      <span className="truncate">{row.username}</span>
    </Link>
  );
}

export function rowKey(row: LostScore | PotentialRow | PlayRow, index: number): string {
  const whose = "user_id" in row ? `${row.user_id}-` : "";
  return row.score_time ? `${whose}${row.beatmap_id ?? "map"}-${row.score_time}-${row.pp}` : `${whose}${row.beatmap_id ?? "map"}-${index}`;
}

function Row({
  score,
  kind,
  place,
  mixed,
  t,
  f,
}: {
  score: LostScore | PotentialRow | PlayRow;
  kind: Kind;
  place: number | null;
  mixed: boolean;
  t: Text;
  f: Format;
}) {
  const { enabled: moving } = useMotion();
  const menu = useRef<MenuHandle>(null);
  const phone = useRef<MenuHandle>(null);
  const top = kind === "potential" ? (score as PotentialRow) : null;
  const play = kind === "plays" ? (score as PlayRow) : null;
  const lost = top?.lost ?? false;
  const accuracy = score.accuracy !== null ? f.accuracy(score.accuracy) : "";
  const map = mapUrl(score.beatmap_id);
  const title = score.title ?? t("unknown");
  const when = score.score_time ? Date.parse(score.score_time) : Number.NaN;
  const lazer = lazerMark("lazer" in score ? score.lazer : false, Number.isFinite(when) ? when / 1000 : Number.POSITIVE_INFINITY, mixed);
  const mods = withClassic(score.mods, lazer);
  const early = lazer === 2 ? t("lazerEarly") : undefined;
  const gap = lostGap(score);
  const keptCaption = keptText(score, t, f);
  const shownAsLost = kind !== "potential" || lost;
  const version = (handle: RefObject<MenuHandle | null>) =>
    score.version && (
      <button
        type="button"
        title={t("viewScore")}
        onClick={(event) => handle.current?.view(event.currentTarget)}
        className="min-w-0 truncate text-left text-acc decoration-acc/40 underline-offset-2 hover:underline"
      >
        {score.version}
      </button>
    );
  const time = Number.isFinite(when) && (
    <time dateTime={score.score_time ?? undefined} title={f.moment(when)} className="shrink-0 text-meta">
      {f.ago(when)}
    </time>
  );
  const practice = "extra" in score && score.extra === "practice" && <span className="chip shrink-0 bg-btn px-2 text-meta">{t("practice")}</span>;
  const link = <MapLink map={map} />;
  const details = (handle: RefObject<MenuHandle | null>) => (event: MouseEvent<HTMLElement>) => {
    if (!(event.target as HTMLElement).closest("a,button")) {
      handle.current?.view(event.currentTarget);
    }
  };
  let extra: ReactNode = gap !== null && gap > 0 && <Loss gap={gap} t={t} f={f} />;
  let sub: ReactNode = keptCaption;
  if (top) {
    extra = top.weighted !== null && <span className="font-semibold text-lbl">{Math.round(top.weighted)}pp</span>;
    sub = lost && gap !== null && gap > 0 ? <Loss gap={gap} t={t} f={f} /> : top.weight !== null && t("weighted", { percent: Math.round(top.weight * 100) });
  }
  return (
    <motion.li layout={moving ? "position" : false} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="group">
      <MobileScore
        title={title}
        artist={score.artist}
        by={t("by")}
        link={link}
        open={details(phone)}
        version={version(phone)}
        when={time}
        mark={practice}
        grade={score.rank}
        accuracy={accuracy}
        extra={extra}
        sub={sub}
        who={
          play && (
            <Link to={`/u/${play.user_id}`} className="mr-1 flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-lbl hover:underline">
              <Avatar id={play.user_id} name={play.username} size={18} />
              <span className="truncate">{play.username}</span>
            </Link>
          )
        }
        mods={mods}
        status={<StatusIcon status={score.status} practice={"extra" in score && score.extra === "practice"} />}
        pp={score.pp}
        ppHint={early}
        lost={lost}
        menu={<ScoreMenu ref={phone} row={score} lost={shownAsLost} />}
      />
      <div className="hidden items-stretch sm:flex">
        <div
          onClick={details(menu)}
          className={`grid min-h-[58px] flex-1 cursor-pointer items-center gap-x-3.5 rounded-lg py-0.5 pl-3 pr-0.5 transition-colors ${GRID[kind]} ${
            lost ? "bg-row-lost group-hover:bg-row-lost-hover" : "bg-row group-hover:bg-row-hover"
          }`}
        >
          {(top || kind === "lost") && (
            <span className="text-right text-sm font-semibold tabular-nums text-muted">{top ? (top.place ?? "") : (place ?? "")}</span>
          )}
          <StatusIcon status={score.status} practice={"extra" in score && score.extra === "practice"} />
          <Grade grade={score.rank} />
          <div className="min-w-0 py-1.5">
            <p className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 truncate text-[15px] font-medium text-lbl">{title}</span>
              {score.artist && (
                <span className="min-w-[3rem] shrink-[2] truncate text-[13px] text-by">
                  {t("by")} {score.artist}
                </span>
              )}
              {link}
            </p>
            <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px]">
              {play && (
                <Link to={`/u/${play.user_id}`} className="shrink-0 font-medium text-lbl hover:underline lg:hidden">
                  {play.username}
                </Link>
              )}
              {version(menu)}
              {time}
              {practice}
              {lost && keptCaption !== null && <span className="hidden shrink-0 text-lost xl:inline">{keptCaption}</span>}
            </p>
          </div>
          {play && <PlayerCell row={play} />}
          <span>
            <Mods mods={mods} />
          </span>
          <span className="text-right text-sm font-medium tabular-nums text-lbl">{accuracy}</span>
          {top && lost ? (
            <Gap
              score={score}
              lost
              hint={top.weight !== null && top.weighted !== null ? t("weightHint", { percent: Math.round(top.weight * 100), pp: f.tenths(top.weighted) }) : undefined}
              t={t}
              f={f}
            />
          ) : top ? (
            <PpBox
              pp={score.pp}
              lost={lost}
              dim={early !== undefined}
              hint={[early, top.weight !== null && top.weighted !== null ? t("weightHint", { percent: Math.round(top.weight * 100), pp: f.tenths(top.weighted) }) : undefined].filter(Boolean).join(" · ") || undefined}
            />
          ) : (
            <Gap score={score} t={t} f={f} />
          )}
        </div>
        <ScoreMenu ref={menu} row={score} lost={shownAsLost} />
      </div>
    </motion.li>
  );
}

export default function ScoreTable({ rows, kind = "lost", toolbar }: { rows: (LostScore | PotentialRow | PlayRow)[]; kind?: Kind; toolbar?: ReactNode }) {
  const t = useSection("table");
  const f = useFormat();
  const mixed = rows.some((row) => "lazer" in row && row.lazer === true);
  const widest = Math.max(1, ...rows.map((row) => row.mods.length + (mixed && !("lazer" in row && row.lazer) ? 1 : 0)));
  const style = { "--mods": `${widest * MOD_WIDTH - 4}px` } as CSSProperties;
  return (
    <div style={style} className="pt-3">
      {toolbar}
      <div aria-hidden className="hidden pb-2 sm:flex">
        <div className={`grid flex-1 items-end gap-x-3.5 pl-3 pr-0.5 text-xs text-meta ${GRID[kind]}`}>
          {(kind === "potential" || kind === "lost") && <span />}
          <span />
          <span />
          <span>{t("beatmap")}</span>
          {kind === "plays" && <span className="hidden lg:block">{t("player")}</span>}
          <span>{t("mods")}</span>
          <span className="text-right">{t("accuracy")}</span>
          <span className="text-center">PP</span>
        </div>
        <span className="w-8 shrink-0" />
      </div>
      <ol className="space-y-1.5">
        {rows.map((row, index) => (
          <Row key={rowKey(row, index)} score={row} kind={kind} place={kind === "lost" ? index + 1 : null} mixed={mixed} t={t} f={f} />
        ))}
      </ol>
    </div>
  );
}
