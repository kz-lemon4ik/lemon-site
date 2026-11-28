export default function Modes<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (id: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[10px] bg-btn p-[3px] text-sm">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`whitespace-nowrap rounded-lg border-2 px-3 py-1 font-medium transition-colors ${
            option.id === value ? "border-acc bg-tog-on text-lbl" : "border-transparent text-muted hover:text-lbl"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
