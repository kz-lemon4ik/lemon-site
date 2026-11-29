import { HelpCircle } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { useDismiss } from "@/lib/dismiss";

const WIDTH = 288;

export default function Hint({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(0);
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, box);
  const show = () => {
    const at = box.current?.getBoundingClientRect().left ?? 0;
    const room = Math.min(WIDTH, window.innerWidth - 32);
    setLeft(Math.min(0, window.innerWidth - 16 - room - at));
    setOpen(true);
  };
  return (
    <span ref={box} className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={show}
        onPointerEnter={(event) => event.pointerType === "mouse" && show()}
        onPointerLeave={(event) => event.pointerType === "mouse" && close()}
        onBlur={close}
        className="grid h-5 w-5 place-items-center rounded-full text-meta transition-colors hover:text-lbl"
      >
        <HelpCircle aria-hidden size={15} />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={{ left, width: `min(${WIDTH}px, calc(100vw - 2rem))` }}
          className="menu-pop absolute top-full z-30 mt-2 rounded-xl bg-bg px-4 py-3 text-left text-sm font-normal leading-snug text-ink shadow-[0_10px_30px_rgba(0,0,0,0.45)] ring-1 ring-divider"
        >
          {text}
        </span>
      )}
    </span>
  );
}
