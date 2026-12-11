import { useState } from "react";
import Tabs from "@/components/Tabs";
import { AUTHOR } from "@/lib/author";
import { useSection } from "@/lib/i18n";
import { smoothly } from "@/lib/smooth";
import { SOON, type Part } from "@/lib/soon";
import { useTheme } from "@/lib/theme";

const PARTS = ["milestones", "unranked", "lost", "maps"] as const;

type Shown = (typeof PARTS)[number];

const isSoon = (part: Shown, soon: ReadonlySet<Part>) => (part === "unranked" || part === "maps") && soon.has(part);

export default function Parts({ start = "milestones", soon = SOON }: { start?: Shown; soon?: ReadonlySet<Part> }) {
  const t = useSection("home");
  const light = useTheme().theme === "light";
  const [part, setPart] = useState<Shown>(start);
  const waits = isSoon(part, soon);
  const image = `/images/window-${part}${light ? "-light" : ""}`;
  return (
    <div>
      <Tabs
        label={t("partsTitle")}
        tabs={PARTS.map((id) => ({ id, label: t(`parts.${id}.name`), note: isSoon(id, soon) ? t("soon") : undefined }))}
        active={part}
        onChange={(next) => smoothly(() => setPart(next))}
      />
      <p className="max-w-3xl pt-4 text-muted">{t(`parts.${part}.about`)}</p>
      <div className={`mt-5 rounded-[1.6rem] p-2.5 sm:p-3 ${light ? "bg-white shadow-[0_24px_60px_rgba(30,20,60,0.16)] ring-1 ring-black/5" : "bg-[#141318] ring-1 ring-black/10"}`}>
        {waits ? (
          <div data-soon={part} className="grid aspect-[1656/1600] w-full place-items-center rounded-2xl bg-bg/60 sm:aspect-[1480/800]">
            <span className="text-2xl font-semibold text-meta">{t("soon")}</span>
          </div>
        ) : (
          <picture>
            <source media="(max-width: 639px)" srcSet={`${image}-phone.webp`} width={1656} height={1600} />
            <img
              src={`${image}.webp`}
              srcSet={`${image}.webp 1480w, ${image}-2x.webp 2960w`}
              sizes="(min-width: 1200px) 1152px, 100vw"
              width={1480}
              height={800}
              loading="lazy"
              alt={t("window", { name: AUTHOR.name })}
              className="w-full rounded-2xl"
            />
          </picture>
        )}
      </div>
    </div>
  );
}
