import { useMemo, useState } from "react";
import ScoreTable from "@/components/ScoreTable";
import SourceTicks from "@/components/SourceTicks";
import type { ExtraRow, PotentialRow } from "@/lib/api";
import { SOURCES, STARTS_WITH, combined, topCounts, type Source } from "@/lib/combined";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

export default function TopTool({
  online,
  lost,
  extras,
  currentPp,
}: {
  online: PotentialRow[];
  lost: PotentialRow[];
  extras: ExtraRow[];
  currentPp: number;
}) {
  const t = useSection("profile");
  const f = useFormat();
  const [on, setOn] = useState<Set<Source>>(() => new Set(STARTS_WITH));
  const shown = SOURCES.filter((source) =>
    source === "lost" ? lost.length > 0 || extras.some((row) => row.lost) : extras.some((row) => row.extra === source),
  );
  const result = useMemo(() => combined(online, lost, extras, on, currentPp), [online, lost, extras, on, currentPp]);
  const counts = topCounts(result.rows);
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
      <SourceTicks
        options={shown.map((id) => ({ id, label: on.has(id) ? `${t(`tool.source.${id}`)} · ${f.whole(counts[id])}` : t(`tool.source.${id}`), apart: id === "lost" }))}
        on={on}
        toggle={toggle}
      />
      {result.rows.length > 0 ? <ScoreTable rows={result.rows} kind="potential" /> : <p className="text-sm text-meta">{t("tool.empty")}</p>}
    </div>
  );
}
