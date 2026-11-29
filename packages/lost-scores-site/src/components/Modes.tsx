import { motion } from "framer-motion";
import { useId } from "react";
import { useMotion } from "@/lib/motion";

export default function Modes<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (id: T) => void; label: string }) {
  const group = useId();
  const { enabled: moving } = useMotion();
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[10px] bg-btn p-[3px] text-sm">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`relative whitespace-nowrap rounded-lg px-3 py-1 font-medium transition-colors ${option.id === value ? "text-lbl" : "text-muted hover:text-lbl"}`}
        >
          {option.id === value && (
            <motion.span
              aria-hidden
              layoutId={group}
              transition={moving ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
              className="absolute inset-0 rounded-lg border-2 border-acc bg-tog-on"
            />
          )}
          <span className="relative">{option.label}</span>
        </button>
      ))}
    </div>
  );
}
