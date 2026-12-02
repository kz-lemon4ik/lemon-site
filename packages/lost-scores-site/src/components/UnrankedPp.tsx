import { useMemo, useState } from "react";
import Hint from "@/components/Hint";
import Modes from "@/components/Modes";
import ScoreTable from "@/components/ScoreTable";
import SourceTicks from "@/components/SourceTicks";
import TopTool from "@/components/TopTool";
import type { ExtraRow, PotentialRow } from "@/lib/api";
import { STARTS_WITH, combined, listedPlays, lostCount, type Source } from "@/lib/combined";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

const KINDS: Source[] = ["loved", "unranked", "practice"];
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
  const [kinds, setKinds] = useState<Set<Source>>(() => new Set(KINDS));
  const [shown, setShown] = useState(SHOWN);
  const topCount = useMemo(() => (online ? combined(online, lost, extras, new Set(STARTS_WITH), currentPp).rows.length : 0), [online, lost, extras, currentPp]);
  const present: Source[] = [...KINDS.filter((kind) => extras.some((row) => row.extra === kind)), ...(extras.some((row) => row.lost) ? (["lost"] as const) : [])];
  const listed = useMemo(() => listedPlays(extras, kinds), [extras, kinds]);
  const count = (id: Source) => (id === "lost" ? lostCount(extras, kinds) : extras.filter((row) => row.extra === id).length);
  const toggle = (kind: Source) =>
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
            options={present.map((id) => ({ id, label: `${t(`tool.source.${id}`)} · ${f.whole(count(id))}`, apart: id === "lost" }))}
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
