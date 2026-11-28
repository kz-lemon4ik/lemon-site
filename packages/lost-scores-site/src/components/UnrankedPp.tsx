import { useMemo, useState } from "react";
import Modes from "@/components/Modes";
import ScoreTable from "@/components/ScoreTable";
import TopTool from "@/components/TopTool";
import type { Extra, ExtraRow, PotentialRow } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

const KINDS: Extra[] = ["loved", "unranked", "practice"];
const SHOWN = 100;

export default function UnrankedPp({
  extras,
  online,
  lost,
  currentPp,
  currentAccuracy,
  waiting,
}: {
  extras: ExtraRow[];
  online: PotentialRow[] | null;
  lost: PotentialRow[];
  currentPp: number;
  currentAccuracy: number | null;
  waiting: React.ReactNode;
}) {
  const t = useSection("profile");
  const f = useFormat();
  const [mode, setMode] = useState<"top" | "plays">("top");
  const [kinds, setKinds] = useState<Set<Extra>>(() => new Set(KINDS));
  const [shown, setShown] = useState(SHOWN);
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
      <Modes
        label={t("unranked.tab")}
        value={mode}
        onChange={setMode}
        options={[
          { id: "top", label: t("tool.top") },
          { id: "plays", label: `${t("tool.plays")} · ${f.whole(extras.length)}` },
        ]}
      />
      {mode === "top" &&
        (online ? (
          <TopTool online={online} lost={lost} extras={extras} currentPp={currentPp} currentAccuracy={currentAccuracy} initial={["ranked", "loved"]} />
        ) : (
          waiting
        ))}
      {mode === "plays" && (
        <div className="space-y-4 pt-4">
          <div role="group" aria-label={t("tool.sources")} className="flex flex-wrap items-center gap-1 rounded-xl bg-row px-4 py-3 text-sm">
            {present.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={kinds.has(kind)}
                onClick={() => toggle(kind)}
                className={`rounded-md px-2.5 py-1 transition-colors ${kinds.has(kind) ? "bg-btn font-semibold text-lbl" : "text-meta hover:text-lbl"}`}
              >
                {t(`tool.source.${kind}`)} · {f.whole(extras.filter((row) => row.extra === kind).length)}
              </button>
            ))}
          </div>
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
