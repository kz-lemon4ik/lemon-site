import { listQuery, type HallView, type Places, type Top } from "@/lib/hall";

type TopOrder = Pick<HallView, "top" | "gained">;

export interface RankingRow {
  username: string;
  user_id: number;
  place: number;
  global_rank: number | null;
  scan_date: string | null;
  lost_scores_count: number;
  total_pp_gain: number;
  current_pp: number;
  potential_pp: number;
  verified: boolean;
  value?: number | null;
  rough?: boolean;
}

export interface LostScore {
  replay: string | null;
  pp: number | null;
  kept_pp: number | null;
  counted_pp?: number | null;
  score: number | null;
  kept_score: number | null;
  beatmap_id: number | null;
  beatmapset_id: number | null;
  artist: string | null;
  title: string | null;
  creator: string | null;
  version: string | null;
  mods: string[];
  accuracy: number | null;
  count100: number | null;
  count50: number | null;
  countMiss: number | null;
  rank: string | null;
  status: string | null;
  score_time: string | null;
}

export interface ScanPage {
  metadata: {
    analysis_timestamp: string | null;
    user_identifier: string;
    user_id?: number;
  };
  summary_stats: {
    lost_scores_found: number;
    lost_scores_total: number;
    current_pp: number;
    potential_pp: number;
    delta_pp: number;
    current_global_rank: number;
    current_accuracy: number | null;
    potential_accuracy: number | null;
    lost_in_top: number | null;
    average_gap?: number | null;
    biggest_gap?: number | null;
    oldest_played?: string | null;
    unranked_gain?: number | null;
    lost_by_status?: Record<LostStatus, number>;
  };
  lost_scores: LostScore[];
  total_count: number;
  verified: boolean;
  hall_rank?: number | null;
  hall_places?: Places | null;
  potential_rank?: number | null;
  include_all?: boolean | null;
  potential_top?: PotentialRow[];
  online_top?: PotentialRow[];
  history?: History | null;
  restored_history?: History | null;
  coverage?: Coverage | null;
  extras?: ExtraRow[];
  extras_count?: number;
}

export interface Coverage {
  kind: "none" | "partial" | "full";
  first: number | null;
  missing: number;
  late: boolean;
}

export interface HistoryFirst {
  milestone: number;
  time: number;
  then: number;
  now: number;
  deleted: boolean;
  overweighted: boolean;
  title: string;
  version: string;
  beatmap_id: number;
  beatmapset_id: number;
  from_profile?: boolean;
  mods?: string;
  earlier?: { time: number; pp: number; title: string; version: string };
  details?: FirstDetails;
  lazer?: boolean;
}

export interface FirstDetails {
  artist: string;
  creator: string;
  accuracy: number;
  hits: { n300: number; n100: number; n50: number; misses: number };
  max_combo: number;
  score: number;
  grade: string;
  score_page?: string;
  loved?: boolean;
  unranked?: boolean;
  without?: HistoryFirst;
}

export interface StarFirsts {
  pass: HistoryFirst[];
  full_combo: HistoryFirst[];
  perfect: HistoryFirst[];
}

export interface History {
  made_at: number;
  first_play?: number;
  first_lazer?: number;
  lazer_since?: number;
  systems: { start: number; name: string; approximate: boolean }[];
  points: { time: number; kept: number; all: number; today?: number }[];
  reworks: { system: number; time: number; before: number; after: number; moved?: { title: string; version: string; creator?: string; before: number; after: number }[] }[];
  firsts_then: HistoryFirst[];
  firsts_now: HistoryFirst[];
  regains?: HistoryFirst[];
  stars?: {
    then: StarFirsts;
    now: StarFirsts;
    then_loved?: StarFirsts;
    now_loved?: StarFirsts;
    then_unranked?: StarFirsts;
    now_unranked?: StarFirsts;
    then_strict?: StarFirsts;
    now_strict?: StarFirsts;
    then_loved_strict?: StarFirsts;
    now_loved_strict?: StarFirsts;
    then_unranked_strict?: StarFirsts;
    now_unranked_strict?: StarFirsts;
  };
  totals_then: { milestone: number; time: number }[];
  totals_now: { milestone: number; time: number }[];
  formulas: number[];
  playcounts?: { time: number; count: number }[];
}

export interface Hall {
  total: number;
  rows: RankingRow[];
}

export interface PlayRow extends LostScore {
  user_id: number;
  username: string;
  place: number | null;
  lazer?: boolean;
}

export interface Plays {
  total: number;
  rows: PlayRow[];
}

export type MedalId =
  | "first"
  | "quarter"
  | "half"
  | "threeQuarters"
  | "all"
  | "ppQuarter"
  | "ppHalf"
  | "ppThreeQuarters"
  | "biggest"
  | "five"
  | "oldest"
  | "fc"
  | "ss"
  | "harder";

export interface MedalState {
  id: MedalId;
  at: number | null;
  have?: number;
  need?: number;
  percent?: boolean;
}

export interface Fix {
  beatmap_id: number;
  beatmapset_id: number | null;
  title: string | null;
  artist: string | null;
  version: string | null;
  creator: string | null;
  status: string | null;
  lost_pp: number;
  kept_pp: number;
  pp: number | null;
  grade: string | null;
  accuracy: number | null;
  mods: string[];
  fc: boolean;
  lazer: boolean;
  fixed_at: number;
}

export interface Progress {
  total: number;
  fixed: number;
  later: number;
  medals: MedalState[];
  fixes: Fix[];
  fixes_total: number;
}

export interface PageQuery {
  offset: number;
  limit: number;
  potential?: boolean;
  extras?: boolean;
  gap?: boolean;
  statuses?: readonly LostStatus[];
}

export const LOST_STATUSES = ["ranked", "loved", "unranked"] as const;

export type LostStatus = (typeof LOST_STATUSES)[number];

export interface PotentialRow extends LostScore {
  place: number | null;
  weight: number | null;
  weighted: number | null;
  lost: boolean;
  lazer?: boolean;
}

export const LAZER_PP_SINCE = 1_706_616_000;

export const CLASSIC = 3;

export type LazerMark = 0 | 1 | 2 | typeof CLASSIC;

export function lazerMark(lazer: boolean | undefined, time: number, mixed = false): LazerMark {
  return !lazer ? (mixed ? CLASSIC : 0) : time < LAZER_PP_SINCE ? 2 : 1;
}

export function withClassic(mods: string[], mark: LazerMark): string[] {
  return mark === CLASSIC ? [...mods, "CL"] : mods;
}

export type Extra = "loved" | "unranked" | "practice";

export interface ExtraRow extends PotentialRow {
  extra: Extra | null;
  kept?: ExtraRow | null;
}

export interface Me {
  id: number;
  username: string;
}

export interface OwnScan {
  id: string;
  made_at: number;
  created_at: number;
  visibility: "public" | "private";
  status: string;
  current_pp: number;
  potential_pp: number;
  lost_pp: number;
  lost_total: number;
  lost_ranked: number;
}

export type PictureKind = "badge" | "lost" | "potential" | "unranked" | "milestones" | "account" | "stars";

export interface Picture {
  kind: PictureKind;
  url: string;
  width: number;
  height: number;
  created_at: number;
}

export interface Pictures {
  username: string | null;
  images: Picture[];
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The server answered ${status}`);
    this.status = status;
  }
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new ApiError(response.status);
  }
  return (await response.json()) as T;
}

const SHARED_MS = 60_000;
const recent = new Map<string, { at: number; data: unknown }>();

async function shared<T>(path: string, signal?: AbortSignal): Promise<T> {
  const known = recent.get(path);
  if (known && Date.now() - known.at < SHARED_MS) {
    return known.data as T;
  }
  const data = await get<T>(path, signal);
  recent.set(path, { at: Date.now(), data });
  return data;
}

async function remove(path: string): Promise<void> {
  const response = await fetch(path, { method: "DELETE", headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new ApiError(response.status);
  }
}

export function pageQuery({ offset, limit, potential = false, extras = false, gap = false, statuses = LOST_STATUSES }: PageQuery): string {
  const wanted = [potential ? "potential" : "", extras ? "extras" : ""].filter(Boolean).join(",");
  return `offset=${offset}&limit=${limit}${wanted ? `&with=${wanted}` : ""}${gap ? "&sort=gap" : ""}${statuses.length < LOST_STATUSES.length ? `&status=${LOST_STATUSES.filter((status) => statuses.includes(status)).join(",")}` : ""}`;
}

export interface AdminRow {
  id: string;
  osu_id: number;
  username: string;
  created_at: number;
  made_at: number;
  published_at: number | null;
  visibility: string;
  status: string;
  lost_pp: number | null;
  global_rank: number | null;
  verdict: string | null;
  attempts: number | null;
  checked_at: number | null;
  notes: number;
  replays: number;
}

export interface AdminList {
  summary: { published: number; waiting: number; flagged: number; flagged_waiting?: number; hidden: number };
  total: number;
  rows: AdminRow[];
}

export interface AdminNote {
  code: string;
  beatmap_id?: number;
  flag: boolean;
  detail: string;
}

export interface AdminScan extends AdminRow {
  previous_names: string[];
  current_pp: number | null;
  potential_pp: number | null;
  lost_total: number;
  lost_ranked: number;
  app: string;
  formula: string;
  queued_at: number | null;
}

export interface AdminAccount {
  osu_id: number;
  username: string;
  created_at: number;
  seen_at: number;
  scans: number;
  published: number;
  app: boolean;
  web: boolean;
  pictures: number;
  pictures_blocked: boolean;
}

export interface AdminAccounts {
  summary: { accounts: number; new_day: number; seen_day: number };
  total: number;
  rows: AdminAccount[];
}

export interface AdminOverview {
  accounts: { total: number; new_day: number; seen_day: number };
  scans: { total: number; day: number; public: number };
  site: { day: number; failed_day: number; daily: number; per_account: number; queued: number; running: number; month_scans: number; month_usd: number; budget: number };
  storage: { bytes: number; class_a: number; usd: number; budget: number; pictures: number; replays: number };
}

export interface AdminRestore {
  active: number;
  waiting: number;
  per_minute: number;
  maps_queued: number;
  calls: number;
  rate: number;
  upstream_wait_s: number;
  minute: { ok: number; waits: number };
  today: { date: string; lists: number; finished: number; submitted: number };
  searches: {
    number: number;
    phase: "maps" | "scores";
    maps: number;
    scores: number;
    waiting: boolean;
    last_ok_s: number | null;
  }[];
}

export interface AdminSiteScan {
  id: string;
  osu_id: number;
  username: string | null;
  created_at: number;
  state: string;
  stage: string | null;
  done: number | null;
  total: number | null;
  size: number;
  started_at: number | null;
  finished_at: number | null;
  error: string | null;
  submission_id: string | null;
  usd: number | null;
}

export interface AdminSiteScans {
  total: number;
  rows: AdminSiteScan[];
}

export interface AdminAccountDetail {
  account: { osu_id: number; username: string; previous_names: string | null; created_at: number; seen_at: number };
  scans: { id: string; created_at: number; made_at: number; published_at: number | null; visibility: string; status: string; current_pp: number | null; lost_pp: number | null; app: string; formula: string; replays: number }[];
  site_scans: { id: string; created_at: number; state: string; stage: string | null; started_at: number | null; finished_at: number | null; error: string | null; submission_id: string | null }[];
  sessions: { kind: string; count: number; last_created: number; expires: number }[];
  files: { pictures: number; pictures_blocked: boolean; replay_files: number; replay_bytes: number };
}

export interface AdminLogEntry {
  at: number;
  osu_id: number | null;
  username: string | null;
  action: string;
  submission_id: string | null;
  detail: string | null;
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(response.status);
  }
  return (await response.json()) as T;
}

export const admin = {
  me: (signal?: AbortSignal) => get<{ admin: boolean; osu_id: number; flagged_waiting?: number }>("/api/admin/me", signal),
  scans: (view: string, offset: number, signal?: AbortSignal) => get<AdminList>(`/api/admin/scans?view=${view}&offset=${offset}`, signal),
  scan: (id: string, signal?: AbortSignal) => get<Omit<AdminScan, "notes"> & { notes: AdminNote[] }>(`/api/admin/scans/${encodeURIComponent(id)}`, signal),
  status: (id: string, status: string) => post<{ id: string; status: string }>(`/api/admin/scans/${encodeURIComponent(id)}/status`, { status }),
  recheck: (id: string) => post<{ id: string }>(`/api/admin/scans/${encodeURIComponent(id)}/recheck`),
  replays: (id: string) => post<{ id: string; removed: number }>(`/api/admin/scans/${encodeURIComponent(id)}/replays`),
  accounts: (offset: number, signal?: AbortSignal) => get<AdminAccounts>(`/api/admin/accounts?offset=${offset}`, signal),
  log: (signal?: AbortSignal) => get<AdminLogEntry[]>("/api/admin/log", signal),
  overview: (signal?: AbortSignal) => get<AdminOverview>("/api/admin/overview", signal),
  restore: (signal?: AbortSignal) => get<AdminRestore>("/api/admin/restore", signal),
  siteScans: (offset: number, signal?: AbortSignal) => get<AdminSiteScans>(`/api/admin/site-scans?offset=${offset}`, signal),
  account: (osuId: number, signal?: AbortSignal) => get<AdminAccountDetail>(`/api/admin/accounts/${osuId}`, signal),
  notify: () => post<{ sent: boolean }>("/api/admin/notify"),
  pictures: (osuId: number, action: "remove" | "block" | "unblock") => post<{ osu_id: number; removed?: number; blocked?: boolean }>(`/api/admin/pictures/${osuId}/${action}`),
};

export const LOGIN_URL = "/api/auth/web-login";

export const api = {
  scanReport: (stage: string, error: string) => {
    const ua = navigator.userAgent;
    const system = /Windows/.test(ua) ? "windows" : /Macintosh/.test(ua) ? "macos" : /Linux/.test(ua) ? "linux" : "other";
    const stages = ["maps", "scan", "pictures"].includes(stage) ? ["upload", "server", stage] : ["upload", "server"];
    return post<{ sent: boolean }>("/api/v1/scan-reports", { version: "7.27.2", system, stages, error });
  },
  rankings: (view: TopOrder, offset: number, limit: number, signal?: AbortSignal) =>
    shared<Hall>(`/api/submissions/list?${listQuery(view)}&offset=${offset}&limit=${limit}`, signal),
  players: (view: TopOrder, ids: number[], signal?: AbortSignal) => shared<Hall>(`/api/submissions/list?${listQuery(view)}&ids=${ids.join(",")}&limit=${ids.length}`, signal),
  notable: (view: TopOrder, signal?: AbortSignal) => shared<Hall>(`/api/submissions/list?${listQuery(view)}&notable=1`, signal),
  plays: (top: Top, offset: number, limit: number, replay: boolean, signal?: AbortSignal) =>
    shared<Plays>(`/api/plays?top=${top}&offset=${offset}&limit=${limit}${replay ? "&replay=1" : ""}`, signal),
  player: (id: string, query: PageQuery, signal?: AbortSignal) => get<ScanPage>(`/api/submissions/${encodeURIComponent(id)}?${pageQuery(query)}`, signal),
  progress: (osuId: number, offset: number, limit: number, signal?: AbortSignal) =>
    get<Progress>(`/api/v1/progress/${osuId}?offset=${offset}&limit=${limit}`, signal),
  scan: (id: string, query: PageQuery, signal?: AbortSignal) => get<ScanPage>(`/api/submission/${encodeURIComponent(id)}?${pageQuery(query)}`, signal),
  me: (signal?: AbortSignal) => get<Me>("/api/user/me", signal),
  ownScans: (signal?: AbortSignal) => get<OwnScan[]>("/api/user/submissions", signal),
  unpublishOwn: (id: string) => post<{ id: string; visibility: string }>(`/api/user/submissions/${encodeURIComponent(id)}/unpublish`),
  deleteOwn: (id: string) => remove(`/api/user/submissions/${encodeURIComponent(id)}`),
  pictures: (osuId: string, signal?: AbortSignal) => get<Pictures>(`/api/v1/images/${encodeURIComponent(osuId)}`, signal),
  removePictures: () => remove("/api/user/images"),
  logout: () => fetch("/api/auth/logout", { method: "POST" }),
};

export function replayUrl(sha256: string): string {
  return `/api/v1/replays/${sha256}`;
}

export function mapUrl(beatmapId: number | null): string | null {
  return beatmapId ? `https://osu.ppy.sh/beatmaps/${beatmapId}` : null;
}

export function countedPp(score: Pick<LostScore, "kept_pp" | "counted_pp">): number | null {
  return score.counted_pp ?? score.kept_pp;
}

export function lostGap(score: Pick<LostScore, "pp" | "kept_pp" | "counted_pp">): number | null {
  const counted = countedPp(score);
  return score.pp !== null && counted !== null ? score.pp - counted : null;
}

export function countedNow(score: Pick<LostScore, "kept_pp" | "counted_pp">): boolean {
  const counted = countedPp(score);
  return counted !== null && score.kept_pp !== null && counted - score.kept_pp >= 0.05;
}
