import { Check } from "lucide-react";
import Hint from "@/components/Hint";
import { useSection } from "@/lib/i18n";

export default function SourceTicks<T extends string>({
  options,
  on,
  toggle,
  label,
}: {
  options: { id: T; label: string; apart?: boolean }[];
  on: ReadonlySet<T>;
  toggle: (id: T) => void;
  label?: string;
}) {
  const t = useSection("profile");
  return (
    <div role="group" aria-label={label ?? t("tool.sources")} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {options.map((option) => (
        <span key={option.id} className="inline-flex items-center">
          {option.apart && <span role="separator" aria-orientation="vertical" className="mr-3 h-4 w-px bg-faint" />}
          <button
            type="button"
            role="checkbox"
            aria-checked={on.has(option.id)}
            onClick={() => toggle(option.id)}
            className={`flex items-center gap-2 rounded-md py-1 transition-colors ${on.has(option.id) ? "text-lbl" : "text-meta hover:text-lbl"}`}
          >
            <span
              aria-hidden
              className={`grid h-[18px] w-[18px] place-items-center rounded-[5px] border-2 transition-colors ${on.has(option.id) ? "border-acc bg-acc text-dark" : "border-faint bg-field"}`}
            >
              {on.has(option.id) && <Check size={12} strokeWidth={3.5} />}
            </span>
            {option.label}
          </button>
          {option.id === "practice" && <Hint label={t("tool.practiceAbout")} text={t("tool.practiceHint")} />}
          {option.id === "lost" && <Hint label={t("tool.lostAbout")} text={t("tool.lostHint")} />}
          {option.id === "strict" && <Hint label={t("milestones.stars.medalsAbout")} text={t("milestones.stars.medalsHint")} />}
        </span>
      ))}
    </div>
  );
}
