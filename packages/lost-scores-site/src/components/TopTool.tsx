import { useMemo, useState } from "react";
import ScoreTable from "@/components/ScoreTable";
import type { ExtraRow, PotentialRow } from "@/lib/api";
import { SOURCES, combined, type Source } from "@/lib/combined";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

function signed(value: number, digits: number): string {
  const rounded = Math.abs(value).toFixed(digits);
  if (Number(rounded) === 0) {
    return `±${rounded}`;
  }
  return `${value < 0 ? "−" : "+"}${rounded}`;
}

function tone(value: number): string {
  if (Math.abs(value) < 0.005) {
    return "text-meta";
  }
  return value < 0 ? "text-down" : "text-up";
}

export default function TopTool({
  online,
  lost,
  extras,
  currentPp,
  currentAccuracy,
  initial,
}: {
  online: PotentialRow[];
  lost: PotentialRow[];
  extras: ExtraRow[];
  currentPp: number;
  currentAccuracy: number | null;
  initial: Source[];
}) {
  const t = useSection("profile");
  const f = useFormat();
  const [on, setOn] = useState<Set<Source>>(() => new Set(initial));
  const shown = SOURCES.filter((source) =>
    source === "ranked" ? online.length > 0 : source === "lost" ? lost.length > 0 : extras.some((row) => row.extra === source),
  );
  const result = useMemo(() => combined(online, lost, extras, on, currentPp), [online, lost, extras, on, currentPp]);
  const gain = result.pp - currentPp;
  const shift = currentAccuracy !== null && result.accuracy !== null ? result.accuracy - currentAccuracy : null;
  const toggle = (source: Source) =>
    setOn((current) => {
      const next = new Set(current);
      if (next.has(source)) {
        next.delete(source);
      } else {
        next.add(source);
      }
      return next;
    });
  return (
    <div className="space-y-4 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl bg-row px-4 py-3">
        <div role="group" aria-label={t("tool.sources")} className="flex flex-wrap items-center gap-1 text-sm">
          {shown.map((source) => (
            <button
              key={source}
              type="button"
              aria-pressed={on.has(source)}
              onClick={() => toggle(source)}
              className={`rounded-md px-2.5 py-1 transition-colors ${on.has(source) ? "bg-btn font-semibold text-lbl" : "text-meta hover:text-lbl"}`}
            >
              {t(`tool.source.${source}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span className="text-2xl font-semibold tabular-nums text-lbl">
            {f.whole(result.pp)}
            <span className="ml-1 text-sm font-normal text-meta">pp</span>
          </span>
          <span className={`text-sm font-semibold tabular-nums ${tone(gain)}`}>{Math.abs(gain) < 0.5 ? "±0" : `${gain < 0 ? "−" : "+"}${f.whole(Math.abs(gain))}`} pp</span>
          {result.accuracy !== null && (
            <span className="text-sm tabular-nums">
              <span className="font-semibold text-lbl">{f.accuracy(result.accuracy)}</span>{" "}
              {shift !== null && <span className={`font-semibold ${tone(shift)}`}>{signed(shift, 2)}%</span>}
            </span>
          )}
          <span className="text-sm text-meta">
            <span className="font-semibold tabular-nums text-lbl">{f.whole(result.added)}</span> {t("tool.added")}
          </span>
        </div>
      </div>
      {result.rows.length > 0 ? <ScoreTable rows={result.rows} kind="potential" /> : <p className="text-sm text-meta">{t("tool.empty")}</p>}
    </div>
  );
}
