import { useMemo, useState } from "react";
import Hint from "@/components/Hint";
import Modes from "@/components/Modes";
import ScoreTable from "@/components/ScoreTable";
import SourceTicks from "@/components/SourceTicks";
import TopTool from "@/components/TopTool";
import type { Extra, ExtraRow, PotentialRow } from "@/lib/api";
import { STARTS_WITH, combined } from "@/lib/combined";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

const KINDS: Extra[] = ["loved", "unranked", "practice"];
const SHOWN = 100;

export default function UnrankedPp({
  extras,
  online,
  lost,
  currentPp,
  waiting,
}: {
  extras: ExtraRow[];
  online: PotentialRow[] | null;
  lost: PotentialRow[];
  currentPp: number;
  waiting: React.ReactNode;
}) {
  const t = useSection("profile");
  const f = useFormat();
  const [mode, setMode] = useState<"top" | "plays">("plays");
  const [kinds, setKinds] = useState<Set<Extra>>(() => new Set(KINDS));
  const [shown, setShown] = useState(SHOWN);
  const topCount = useMemo(() => (online ? combined(online, lost, extras, new Set(STARTS_WITH), currentPp).rows.length : 0), [online, lost, extras, currentPp]);
  const present = KINDS.filter((kind) => extras.some((row) => row.extra === kind));
  const listed = useMemo(
    () => extras.filter((row) => row.extra !== null && kinds.has(row.extra)).map((row, index) => ({ ...row, place: index + 1, weight: null, weighted: null })),
    [extras, kinds],
  );
  const toggle = (kind: Extra) =>
    setKinds((current) => {
      const next = new Set(current);
      if (next.has(kind)) {
        next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Modes
          label={t("unranked.tab")}
          value={mode}
          onChange={setMode}
          options={[
            { id: "plays", label: `${t("tool.plays")} · ${f.whole(extras.length)}` },
            { id: "top", label: topCount > 0 ? `${t("tool.top")} · ${f.whole(topCount)}` : t("tool.top") },
          ]}
        />
        <Hint label={t("unranked.about")} text={t("unranked.hint")} />
      </div>
      {mode === "top" &&
        (online ? (
          <TopTool online={online} lost={lost} extras={extras} currentPp={currentPp} />
        ) : (
          waiting
        ))}
      {mode === "plays" && (
        <div className="space-y-4 pt-4">
          <SourceTicks
            options={present.map((id) => ({ id, label: `${t(`tool.source.${id}`)} · ${f.whole(extras.filter((row) => row.extra === id).length)}` }))}
            on={kinds}
            toggle={toggle}
          />
          {listed.length > 0 ? <ScoreTable rows={listed.slice(0, shown)} kind="potential" /> : <p className="text-sm text-meta">{t("tool.empty")}</p>}
          {listed.length > shown && (
            <button type="button" onClick={() => setShown((count) => count + SHOWN)} className="w-full rounded-xl bg-row py-3 text-sm font-semibold text-lbl transition-colors hover:bg-btn">
              {t("showMore")} · {f.whole(listed.length - shown)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
