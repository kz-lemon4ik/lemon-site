import Slider from "@/components/Slider";
import { useMore } from "@/lib/more";
import { useSlider } from "@/lib/slider";

interface Tab<T extends string> {
  id: T;
  label: string;
  note?: string;
}

interface Props<T extends string> {
  tabs: Tab<T>[];
  active: T;
  onChange: (id: T) => void;
  label: string;
}

export default function Tabs<T extends string>({ tabs, active, onChange, label }: Props<T>) {
  const key = `${active}|${tabs.map((tab) => tab.label).join("|")}`;
  const { box, bar } = useSlider<HTMLDivElement>(key);
  const more = useMore(box, key);
  return (
    <div className="border-b border-divider">
      <div
        ref={box}
        role="tablist"
        aria-label={label}
        data-more={more}
        className="fade-aside scrollbar-none relative flex gap-4 overflow-x-auto text-[15px] sm:gap-6 sm:text-base"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === active}
            onClick={() => onChange(tab.id)}
            className={`whitespace-nowrap py-3 font-medium transition-colors ${tab.id === active ? "text-lbl" : "text-muted hover:text-lbl"}`}
          >
            {tab.label}
            {tab.note && (
              <>
                {" "}
                <span className="ml-0.5 text-xs font-normal text-meta">{tab.note}</span>
              </>
            )}
          </button>
        ))}
        <Slider bar={bar} />
      </div>
    </div>
  );
}
