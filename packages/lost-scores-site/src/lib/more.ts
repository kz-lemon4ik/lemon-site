import { useLayoutEffect, useState, type RefObject } from "react";

export type More = "none" | "start" | "end" | "both";

const SLACK = 1.5;

export function moreAside(scrolled: number, width: number, full: number): More {
  const start = scrolled > SLACK;
  const end = scrolled + width < full - SLACK;
  return start && end ? "both" : start ? "start" : end ? "end" : "none";
}

export function useMore<T extends HTMLElement>(box: RefObject<T | null>, key: string): More {
  const [more, setMore] = useState<More>("none");
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) {
      return;
    }
    const measure = () => setMore(moreAside(element.scrollLeft, element.clientWidth, element.scrollWidth));
    const active = element.querySelector<HTMLElement>('[aria-selected="true"]');
    if (active) {
      const past = active.offsetLeft + active.offsetWidth - element.clientWidth;
      element.scrollLeft = Math.min(active.offsetLeft, Math.max(element.scrollLeft, past));
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [box, key]);
  return more;
}
