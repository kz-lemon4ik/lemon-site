import Hint from "@/components/Hint";
import type { Progress } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

export function FixBar({ progress }: { progress: Progress }) {
  const t = useSection("progress");
  const f = useFormat();
  if (progress.total === 0) {
    return null;
  }
  const share = progress.total > 0 ? progress.fixed / progress.total : 0;
  const percent = progress.total > 0 ? Math.floor((progress.fixed * 100) / progress.total) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <p className="text-meta">
          {t("fixed")} <span className="font-semibold tabular-nums text-lbl">{f.whole(progress.fixed)}</span> {t("of", { total: f.whole(progress.total) })}{" "}
          <Hint label={t("about")} text={t("hint")} />
        </p>
        <p className="font-semibold tabular-nums text-lbl">{percent}%</p>
      </div>
      <div className="mt-2 h-2 rounded-full bg-btn">
        <div className="h-full rounded-full bg-gradient-to-r from-acc to-osu shadow-[0_0_10px_rgb(var(--c-acc)/0.45)]" style={{ width: `${share * 100}%` }} />
      </div>
      {progress.later > 0 && <p className="mt-2 text-xs text-meta">{t("later", { count: f.whole(progress.later) })}</p>}
    </div>
  );
}
