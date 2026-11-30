import { useState } from "react";
import type { ScanPage } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";
import { summaryOf } from "@/lib/milestones";
import { useTheme } from "@/lib/theme";

export default function ShareBadge({ page }: { page: ScanPage }) {
  const t = useSection("profile");
  const f = useFormat();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const light = useTheme().theme === "light";
  const userId = page.metadata.user_id;
  const summary = summaryOf(page, f);
  const date = page.metadata.analysis_timestamp ? f.day(page.metadata.analysis_timestamp) : null;

  return (
    <div className={`${light ? "" : "theme-dark "}relative aspect-[26/7] w-full overflow-hidden rounded-[3cqw] text-left font-sans [container-type:inline-size]`}>
      <img src={light ? "/images/badge-backdrop-light.webp" : "/images/badge-backdrop.webp"} alt="" className="absolute inset-0 h-full w-full" />
      <div className="absolute left-[3.46cqw] top-[3.46cqw] h-[20cqw] w-[20cqw] overflow-hidden rounded-[2.7cqw] bg-btn">
        {userId && !avatarFailed && (
          <img src={`https://a.ppy.sh/${userId}`} alt="" onError={() => setAvatarFailed(true)} className="h-full w-full object-cover" />
        )}
      </div>
      <div className="absolute left-[26.92cqw] top-[2.7cqw] flex h-[21.5cqw] w-[69.6cqw] flex-col justify-center leading-tight">
        <div className="flex items-center gap-[1.54cqw]">
          <span className="min-w-0 flex-1 truncate text-[5cqw] font-semibold text-hero">{page.metadata.user_identifier}</span>
          <img src="/lemon.svg" alt="" className="h-[4.62cqw] w-[4.62cqw]" />
        </div>
        <div className="flex items-center gap-[1.15cqw] text-[2.885cqw] font-semibold tabular-nums text-hero">
          {summary.rank && (
            <>
              <span>{summary.rank}</span>
              <span className="font-normal text-meta">·</span>
            </>
          )}
          <span className="min-w-0 flex-1 truncate">
            {summary.pp} pp
            {summary.peak && <span className="text-meta"> · {t("summary.peak", { pp: summary.peak })}</span>}
          </span>
          {date && <span className="text-[2.4cqw] font-normal text-meta">{date}</span>}
        </div>
        <dl className="mt-[1.6cqw] flex gap-[4.6cqw]">
          {summary.items.map((item) => (
            <div key={item.key} className="flex flex-col-reverse">
              <dt className="text-[2.3cqw] text-meta">{t(item.label)}</dt>
              <dd className={`text-[4.2cqw] font-semibold leading-none tabular-nums ${item.tone}`}>{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
