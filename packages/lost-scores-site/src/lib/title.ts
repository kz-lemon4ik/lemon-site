import { useEffect } from "react";

export const HOME_TITLE = "osu!Scans: lost scores and pp history for osu!stable";

export function useTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · osu!Scans` : HOME_TITLE;
  }, [title]);
}

export function useCanonical(pathname: string): void {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (link) {
      link.href = new URL(pathname, "https://osu.scans.moe").href;
    }
  }, [pathname]);
}

export function useNoIndex(): void {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.append(meta);
    return () => meta.remove();
  }, []);
}
