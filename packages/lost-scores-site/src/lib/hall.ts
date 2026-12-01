import type { Format } from "@/lib/format";
import { SOON, type Part } from "@/lib/soon";

export const TOPS = ["reworks", "loved", "unranked", "lost"] as const;

export type Top = (typeof TOPS)[number];

export interface HallView {
  top: Top;
  plays: boolean;
  known: boolean;
  gained: boolean;
  replay: boolean;
  page: number;
  me: string | null;
}

export type Places = Partial<Record<Top, number | null>>;

export interface Placed {
  top: Top;
  place: number;
}

const HOME = "/rankings";
const TITLE_PLACES = 50;
const PODIUM = 3;

const isTop = (name: string | undefined): name is Top => (TOPS as readonly string[]).includes(name ?? "");

export const hasPlays = (top: Top): boolean => top !== "reworks";

export const isSoon = (top: Top, soon: ReadonlySet<Part> = SOON): boolean => (top === "loved" || top === "unranked") && soon.has("unranked");

export function viewOf(name: string | undefined, params: URLSearchParams): HallView {
  const top = isTop(name) ? name : "reworks";
  const plays = hasPlays(top) && params.get("view") === "plays";
  const known = !plays && params.get("known") === "1";
  const me = params.get("me");
  const page = Number(params.get("page") ?? "1");
  return {
    top,
    plays,
    known,
    gained: top === "reworks" && params.get("order") === "gained",
    replay: plays && top === "lost" && params.get("replay") === "1",
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    me: !plays && !known && me && /^\d{1,10}$/.test(me) ? me : null,
  };
}

export function linkTo(view: Pick<HallView, "top"> & Partial<HallView>): string {
  const query = new URLSearchParams();
  if (view.plays) {
    query.set("view", "plays");
  }
  if (view.replay) {
    query.set("replay", "1");
  }
  if (view.gained) {
    query.set("order", "gained");
  }
  if (view.known) {
    query.set("known", "1");
  }
  if (view.page && view.page > 1) {
    query.set("page", String(view.page));
  }
  if (view.me) {
    query.set("me", view.me);
  }
  const text = query.toString();
  return `${view.top === "reworks" ? HOME : `${HOME}/${view.top}`}${text ? `?${text}` : ""}`;
}

export function movedTo(name: string | undefined, params: URLSearchParams): string | null {
  const to = new URLSearchParams(params);
  if (name === "plays" || name === "known") {
    to.set(name === "plays" ? "view" : "known", name === "plays" ? "plays" : "1");
    return linkTo(viewOf("lost", to));
  }
  if (name === "reworks") {
    return linkTo(viewOf(name, params));
  }
  return name === undefined || isTop(name) ? null : HOME;
}

export function pastEnd(view: HallView, rows: number): string | null {
  return view.page > 1 && rows === 0 ? linkTo({ ...view, page: 1, me: null }) : null;
}

export function listQuery({ top, gained }: Pick<HallView, "top" | "gained">): string {
  return `top=${top}${gained ? "&order=gained" : ""}`;
}

export interface Shown {
  text: string;
  tone: "down" | "up" | "none";
}

export function shownValue(top: Top, value: number | null | undefined, rough: boolean, f: Pick<Format, "whole" | "tenths">): Shown {
  if (value === null || value === undefined) {
    return { text: "–", tone: "none" };
  }
  const change = top === "lost" ? -value : value;
  const size = top === "reworks" ? f.whole(Math.abs(Math.round(change))) : f.tenths(Math.abs(change));
  const steps = Math.round(Math.abs(change) * (top === "reworks" ? 1 : 10));
  const tone = steps === 0 ? "none" : change < 0 ? "down" : "up";
  const sign = { down: "−", up: "+", none: "" }[tone];
  return { text: `${rough ? "≈ " : ""}${sign}${size} pp`, tone };
}

export function golden({ top, gained }: Pick<HallView, "top" | "gained">, value: number | null | undefined, place: number): boolean {
  if (value === null || value === undefined || place > PODIUM) {
    return false;
  }
  return top === "reworks" ? Math.round(gained ? value : -value) > 0 : Math.round(value * 10) > 0;
}

function open(places: Places | null | undefined, soon: ReadonlySet<Part>): Placed[] {
  return TOPS.flatMap((top) => {
    const place = isSoon(top, soon) ? null : places?.[top];
    return place ? [{ top, place }] : [];
  });
}

const firstOf = (placed: Placed[]): Placed | null => placed.reduce<Placed | null>((best, next) => (best && best.place <= next.place ? best : next), null);

export function bestPlace(places: Places | null | undefined, soon: ReadonlySet<Part> = SOON): Placed | null {
  return firstOf(open(places, soon).filter(({ place }) => place <= TITLE_PLACES));
}

export function homeOf(places: Places | null | undefined, wanted: Top, soon: ReadonlySet<Part> = SOON): Placed | null {
  const placed = open(places, soon);
  return placed.find(({ top }) => top === wanted) ?? firstOf(placed);
}
