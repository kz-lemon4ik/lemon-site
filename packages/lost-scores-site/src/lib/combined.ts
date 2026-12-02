import type { ExtraRow, LostScore, PotentialRow } from "@/lib/api";

export type Source = "loved" | "unranked" | "practice" | "lost";

export const SOURCES: Source[] = ["loved", "unranked", "practice", "lost"];

export const STARTS_WITH: Source[] = ["loved"];

const GIVES_PP = new Set(["ranked", "approved"]);
const TOP = 200;
const WEIGHT = 0.95;

export interface Combined {
  pp: number;
  accuracy: number | null;
  added: number;
  rows: PotentialRow[];
}

export function weightedSum(rows: { pp: number | null }[]): number {
  return rows
    .map((row) => row.pp ?? 0)
    .sort((a, b) => b - a)
    .slice(0, TOP)
    .reduce((sum, pp, index) => sum + pp * WEIGHT ** index, 0);
}

export function shownRow(row: ExtraRow, lostOn: boolean): ExtraRow | null {
  return row.lost && !lostOn ? (row.kept ?? null) : row;
}

function ofKinds(extras: ExtraRow[], on: ReadonlySet<Source>): ExtraRow[] {
  return extras.flatMap((row) => {
    const shown = row.extra !== null && on.has(row.extra) ? shownRow(row, on.has("lost")) : null;
    return shown ? [shown] : [];
  });
}

export function listedPlays(extras: ExtraRow[], on: ReadonlySet<Source>): ExtraRow[] {
  return ofKinds(extras, on)
    .sort((a, b) => (b.pp ?? 0) - (a.pp ?? 0))
    .map((row, index) => ({ ...row, place: index + 1, weight: null, weighted: null }));
}

export function lostCount(extras: ExtraRow[], on: ReadonlySet<Source>): number {
  return extras.filter((row) => row.lost && row.extra !== null && on.has(row.extra)).length;
}

export function topCounts(rows: { extra?: string | null; lost?: boolean | null }[]): Record<Source, number> {
  const of = (extra: Source) => rows.filter((row) => row.extra === extra).length;
  return { loved: of("loved"), unranked: of("unranked"), practice: of("practice"), lost: rows.filter((row) => row.lost).length };
}

export function asLost(row: LostScore): PotentialRow {
  return { ...row, place: null, weight: null, weighted: null, lost: true };
}

export function combined(online: PotentialRow[], lost: PotentialRow[], extras: ExtraRow[], on: ReadonlySet<Source>, currentPp: number): Combined {
  const candidates: { row: PotentialRow; ranked: boolean }[] = [
    ...online.map((row) => ({ row: { ...row, lost: false }, ranked: true })),
    ...(on.has("lost") ? lost.filter((row) => GIVES_PP.has(row.status ?? "")).map((row) => ({ row: { ...row, lost: true }, ranked: false })) : []),
    ...ofKinds(extras, on).map((row) => ({ row, ranked: false })),
  ];
  const best = new Map<string, { row: PotentialRow; ranked: boolean }>();
  candidates.forEach((candidate, index) => {
    const id = candidate.row.beatmap_id;
    const key = id !== null && id !== 0 ? `map${id}` : `row${index}`;
    const current = best.get(key);
    if (!current || (candidate.row.pp ?? 0) > (current.row.pp ?? 0)) {
      best.set(key, candidate);
    }
  });
  const top = [...best.values()].sort((a, b) => (b.row.pp ?? 0) - (a.row.pp ?? 0)).slice(0, TOP);
  const rows = top.map(({ row }, index) => ({ ...row, place: index + 1, weight: WEIGHT ** index, weighted: (row.pp ?? 0) * WEIGHT ** index }));
  const weightedTop = rows.reduce((sum, row) => sum + (row.weighted ?? 0), 0);
  const bonus = currentPp - weightedSum(online);
  const totalWeight = rows.reduce((sum, row) => sum + (row.weight ?? 0), 0);
  const accuracy = rows.reduce((sum, row) => sum + (row.accuracy ?? 0) * (row.weight ?? 0), 0);
  return {
    pp: bonus + weightedTop,
    accuracy: totalWeight > 0 ? accuracy / totalWeight : null,
    added: top.filter((entry) => !entry.ranked).length,
    rows,
  };
}
