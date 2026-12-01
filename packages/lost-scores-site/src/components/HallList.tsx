import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import Avatar from "@/components/Avatar";
import { CheckMark } from "@/components/Chips";
import Tabs from "@/components/Tabs";
import type { RankingRow } from "@/lib/api";
import { TOPS, golden, isSoon, shownValue, type HallView, type Top } from "@/lib/hall";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";
import { SOON, type Part } from "@/lib/soon";

const COLUMNS: Record<"plain" | "lost", string> = {
  plain: "grid-cols-[2.5rem_1fr_auto] md:grid-cols-[3rem_1fr_9rem_8rem]",
  lost: "grid-cols-[2.5rem_1fr_auto] md:grid-cols-[3rem_1fr_7rem_11rem_5.5rem] lg:grid-cols-[3rem_1fr_8rem_12rem_6rem_5.5rem]",
};

const TONES = { down: "text-down", up: "text-up", none: "text-meta" };

const SECTION: Record<Top, string> = { reworks: "milestones", loved: "unranked", unranked: "unranked", lost: "lost" };

function PlayerRow({ row, view, columns }: { row: RankingRow; view: HallView; columns: string }) {
  const t = useSection("hall");
  const f = useFormat();
  const ref = useRef<HTMLLIElement>(null);
  const mine = String(row.user_id) === view.me;
  const value = row.value ?? (view.top === "lost" ? row.total_pp_gain : null);
  const shown = shownValue(view.top, value, row.rough === true, f);
  useEffect(() => {
    if (mine) {
      ref.current?.scrollIntoView({ block: "center" });
    }
  }, [mine]);
  return (
    <li ref={ref}>
      <Link
        to={`/u/${row.user_id}`}
        state={{ view: SECTION[view.top] }}
        aria-current={mine ? "true" : undefined}
        className={`grid items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-btn sm:px-4 ${columns} ${mine ? "bg-row-hi ring-1 ring-acc/60" : "bg-row"}`}
      >
        <span className={`text-lg font-semibold tabular-nums ${golden(view, value, row.place) ? "text-gold" : "text-muted"}`}>{f.whole(row.place)}</span>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar id={row.user_id} name={row.username} size={38} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-lbl">{row.username}</span>
            {view.known && row.global_rank ? (
              <span className="block text-sm text-meta">{t("globalRank", { rank: f.whole(row.global_rank) })}</span>
            ) : (
              row.scan_date && <span className="block text-sm text-meta">{f.ago(row.scan_date)}</span>
            )}
          </span>
        </span>
        <span title={row.rough ? t("rough") : undefined} className={`whitespace-nowrap text-right text-lg font-medium leading-tight tabular-nums md:text-left ${TONES[shown.tone]}`}>
          {shown.text}
        </span>
        <span className="hidden text-ink md:block">{f.whole(row.current_pp)}</span>
        {view.top === "lost" && (
          <>
            <span className="hidden text-ink lg:block">{f.whole(row.lost_scores_count)}</span>
            <span className="hidden justify-center md:flex">
              <CheckMark verified={row.verified} />
            </span>
          </>
        )}
      </Link>
    </li>
  );
}

export default function HallList({ rows, view }: { rows: RankingRow[]; view: HallView }) {
  const t = useSection("hall");
  const columns = COLUMNS[view.top === "lost" ? "lost" : "plain"];
  return (
    <>
      <div className={`hidden gap-3 px-4 pb-1 pt-4 text-sm text-meta md:grid ${columns}`}>
        <span>#</span>
        <span>{t("player")}</span>
        <span>{t(`column.${view.top}`)}</span>
        <span>{t("profilePp")}</span>
        {view.top === "lost" && (
          <>
            <span className="hidden lg:block">{t("lostPlays")}</span>
            <span className="text-center">{t("check")}</span>
          </>
        )}
      </div>
      <ol className="space-y-2 pt-3 sm:pt-1">
        {rows.map((row) => (
          <PlayerRow key={row.user_id} row={row} view={view} columns={columns} />
        ))}
      </ol>
    </>
  );
}

export function HallTabs({ active, onChange, soon = SOON }: { active: Top; onChange: (top: Top) => void; soon?: ReadonlySet<Part> }) {
  const t = useSection("hall");
  return (
    <Tabs
      label={t("tabsLabel")}
      tabs={TOPS.map((id) => ({ id, label: t(`tops.${id}`), note: isSoon(id, soon) ? t("soon") : undefined }))}
      active={active}
      onChange={onChange}
    />
  );
}
