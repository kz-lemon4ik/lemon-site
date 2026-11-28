import type { ExtraRow, LostScore, PotentialRow } from "@/lib/api";

export type Source = "ranked" | "lost" | "loved" | "unranked" | "practice";

export const SOURCES: Source[] = ["ranked", "lost", "loved", "unranked", "practice"];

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

export function asLost(row: LostScore): PotentialRow {
  return { ...row, place: null, weight: null, weighted: null, lost: true };
}

export function combined(online: PotentialRow[], lost: PotentialRow[], extras: ExtraRow[], on: ReadonlySet<Source>, currentPp: number): Combined {
  const candidates: { row: PotentialRow; ranked: boolean }[] = [
    ...(on.has("ranked") ? online.map((row) => ({ row: { ...row, lost: false }, ranked: true })) : []),
    ...(on.has("lost") ? lost.filter((row) => GIVES_PP.has(row.status ?? "")).map((row) => ({ row: { ...row, lost: true }, ranked: false })) : []),
    ...extras.filter((row) => row.extra !== null && on.has(row.extra)).map((row) => ({ row, ranked: false })),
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
  const bonus = on.has("ranked") ? currentPp - weightedSum(online) : 0;
  const totalWeight = rows.reduce((sum, row) => sum + (row.weight ?? 0), 0);
  const accuracy = rows.reduce((sum, row) => sum + (row.accuracy ?? 0) * (row.weight ?? 0), 0);
  return {
    pp: bonus + weightedTop,
    accuracy: totalWeight > 0 ? accuracy / totalWeight : null,
    added: top.filter((entry) => !entry.ranked).length,
    rows,
  };
}
