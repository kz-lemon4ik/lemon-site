import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import ScoreTable from "@/components/ScoreTable";
import type { ExtraRow, PotentialRow } from "@/lib/api";
import { SOURCES, combined, type Source } from "@/lib/combined";
import { useSection } from "@/lib/i18n";

export default function TopTool({
  online,
  lost,
  extras,
  currentPp,
  initial,
}: {
  online: PotentialRow[];
  lost: PotentialRow[];
  extras: ExtraRow[];
  currentPp: number;
  initial: Source[];
}) {
  const t = useSection("profile");
  const [on, setOn] = useState<Set<Source>>(() => new Set(initial));
  const shown = SOURCES.filter((source) =>
    source === "ranked" ? online.length > 0 : source === "lost" ? lost.length > 0 : extras.some((row) => row.extra === source),
  );
  const result = useMemo(() => combined(online, lost, extras, on, currentPp), [online, lost, extras, on, currentPp]);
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
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-row px-4 py-3">
        <div role="group" aria-label={t("tool.sources")} className="flex flex-wrap items-center gap-1 text-sm">
          {shown.map((source) => (
            <button
              key={source}
              type="button"
              role="checkbox"
              aria-checked={on.has(source)}
              onClick={() => toggle(source)}
              className={`flex items-center gap-2 rounded-md px-2 py-1 transition-colors ${on.has(source) ? "text-lbl" : "text-meta hover:text-lbl"}`}
            >
              <span
                aria-hidden
                className={`grid h-[18px] w-[18px] place-items-center rounded-[5px] border-2 transition-colors ${on.has(source) ? "border-acc bg-acc text-ink" : "border-divider bg-field"}`}
              >
                {on.has(source) && <Check size={12} strokeWidth={3.5} />}
              </span>
              {t(`tool.source.${source}`)}
            </button>
          ))}
        </div>
      </div>
      {result.rows.length > 0 ? <ScoreTable rows={result.rows} kind="potential" /> : <p className="text-sm text-meta">{t("tool.empty")}</p>}
    </div>
  );
}
