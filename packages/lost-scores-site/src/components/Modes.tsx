import { useSlider } from "@/lib/slider";

export default function Modes<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (id: T) => void; label: string }) {
  const { box, bar } = useSlider<HTMLDivElement>(`${value}|${options.map((option) => option.label).join("|")}`);
  return (
    <div ref={box} role="group" aria-label={label} className="relative inline-flex rounded-[10px] bg-btn p-[3px] text-sm">
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-[3px] left-0 rounded-lg border-2 border-acc bg-tog-on ${bar?.ready ? "transition-[transform,width] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]" : ""} ${bar ? "" : "opacity-0"}`}
        style={bar ? { transform: `translateX(${bar.left}px)`, width: bar.width } : undefined}
      />
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`relative whitespace-nowrap rounded-lg px-3 py-1 font-medium transition-colors max-[400px]:px-2 max-[400px]:text-[13px] max-[340px]:px-1.5 max-[340px]:text-xs ${option.id === value ? "text-lbl" : "text-muted hover:text-lbl"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
