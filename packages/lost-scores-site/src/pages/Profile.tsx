import { CheckCircle2, HelpCircle, Image as ImageIcon, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Avatar from "@/components/Avatar";
import ConfirmButton from "@/components/ConfirmButton";
import Consent from "@/components/Consent";
import FadeIn from "@/components/FadeIn";
import FixedTable from "@/components/FixedTable";
import Hint from "@/components/Hint";
import { Cover, PageShell, Sheet } from "@/components/Layout";
import { LostTop } from "@/components/LostTop";
import Milestones from "@/components/Milestones";
import Modes from "@/components/Modes";
import ModeSwitch from "@/components/ModeSwitch";
import { FixBar } from "@/components/Progress";
import ScansChart from "@/components/ScansChart";
import ScoreTable from "@/components/ScoreTable";
import { Message, Rows } from "@/components/States";
import StatusTicks from "@/components/StatusTicks";
import Tabs from "@/components/Tabs";
import UnrankedPp from "@/components/UnrankedPp";
import {
  api,
  ApiError,
  LOGIN_URL,
  LOST_STATUSES,
  type ExtraRow,
  type Fix,
  type LostScore,
  type LostStatus,
  type Me,
  type OwnScan,
  type PotentialRow,
  type Progress,
  type ScanPage,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { rememberPage } from "@/lib/back";
import { asLost } from "@/lib/combined";
import { useFormat } from "@/lib/format";
import { bestPlace, linkTo, type Placed } from "@/lib/hall";
import { useSection, type Words } from "@/lib/i18n";
import { restoredHistory, shownHistory, summaryOf } from "@/lib/milestones";
import { track } from "@/lib/progress";
import { smoothly } from "@/lib/smooth";
import { useTitle } from "@/lib/title";

type Text = Words<"profile">;

const PAGE = 50;
const FIX_PAGE = 20;

type Load =
  | { status: "loading" }
  | { status: "ready"; page: ScanPage; rows: LostScore[] }
  | { status: "missing" }
  | { status: "error" };

type Found = {
  rows: PotentialRow[];
  online: PotentialRow[];
  lost: PotentialRow[];
  extras: ExtraRow[];
};

type Top =
  | { status: "idle" }
  | { status: "loading" }
  | ({ status: "ready" } & Found)
  | { status: "error" };

type View = "lost" | "milestones" | "unranked" | "scans";

type LostMode = "lost" | "top" | "fixed";

function statusesOf(picked: string): LostStatus[] {
  return LOST_STATUSES.filter((status) => picked.split(",").includes(status));
}

function isOwner(me: Me | null, id: string): me is Me {
  return me !== null && (String(me.id) === id || me.username.toLowerCase() === id.toLowerCase());
}

export function HallTitle({ title, me }: { title: Placed; me: string }) {
  const t = useSection("profile");
  const f = useFormat();
  return (
    <Link
      to={linkTo({ top: title.top, me })}
      className="chip max-w-full whitespace-normal rounded-xl bg-acc/15 text-acc transition-colors hover:bg-acc/25"
    >
      {t("hallTitle", { place: f.whole(title.place), top: t(`hallTop.${title.top}`) })}
    </Link>
  );
}

export function Summary({
  page,
}: {
  page: Pick<ScanPage, "summary_stats" | "history" | "coverage">;
}) {
  const t = useSection("profile");
  const f = useFormat();
  const summary = summaryOf(page, f);
  return (
    <div className="mt-5">
      <dl
        className={`grid gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-12 ${summary.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
      >
        {summary.map((item) => (
          <div
            key={item.key}
            title={item.hint && t(item.hint)}
            data-apart={item.apart || undefined}
            className="flex flex-col-reverse sm:data-[apart]:border-l sm:data-[apart]:border-meta/40 sm:data-[apart]:pl-12"
          >
            <dt className="text-xs text-meta">{t(item.label)}</dt>
            <dd className={`text-2xl font-semibold tabular-nums ${item.tone}`}>{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ScanState({ scan, t }: { scan: OwnScan; t: Text }) {
  const check = useSection("check");
  if (scan.visibility === "private") {
    return <span className="chip bg-btn text-muted">{t("private")}</span>;
  }
  const [Icon, tone, label] =
    scan.status === "verified"
      ? [CheckCircle2, "text-up", `${t("verifiedState")}. ${check("verifiedHint")}`]
      : scan.status === "unverified"
        ? [HelpCircle, "text-meta", `${t("checkingState")}. ${check("checkingHint")}`]
        : [
            XCircle,
            "text-down",
            `${scan.status === "failed" ? t("checkFailed") : t("hidden")}. ${t("hiddenHint")}`,
          ];
  return (
    <span role="img" aria-label={label} title={label} className="grid place-items-center">
      <Icon aria-hidden size={20} className={tone} />
    </span>
  );
}

function Band({ progress }: { progress: Progress | "loading" }) {
  return (
    <div className="-mx-4 mt-6 border-y border-divider bg-band px-4 py-4 sm:-mx-6 sm:px-6">
      <div className="w-full sm:w-80">
        {progress === "loading" ? (
          <div aria-hidden>
            <span className="block h-5 w-32 animate-pulse rounded bg-btn" />
            <span className="mt-2 block h-3.5 animate-pulse rounded-full bg-btn" />
          </div>
        ) : (
          <FixBar progress={progress} />
        )}
      </div>
    </div>
  );
}

type Action = "unpublish" | "delete";

function OwnScans({
  id,
  scans,
  current,
  act,
  t,
}: {
  id: string;
  scans: OwnScan[];
  current: string | null;
  act: (scan: OwnScan, action: Action) => Promise<void>;
  t: Text;
}) {
  const f = useFormat();
  if (scans.length === 0) {
    return <Message title={t("noScansTitle")}>{t("noScans")}</Message>;
  }
  return (
    <ol className="space-y-1.5 pt-3">
      {scans.map((scan) => (
        <li
          key={scan.id}
          className={`flex flex-wrap items-center gap-x-3 rounded-lg bg-row pr-3 ${scan.id === current ? "ring-1 ring-acc/50" : ""}`}
        >
          <Link
            to={`/u/${encodeURIComponent(id)}?scan=${scan.id}`}
            aria-current={scan.id === current ? "page" : undefined}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-1 rounded-lg px-4 py-3 transition-colors hover:bg-btn/60"
          >
            <span className="font-medium text-lbl">{f.day(scan.made_at * 1000)}</span>
            <span className="font-semibold text-down">{f.lostPp(scan.lost_pp)}</span>
            <span className="text-muted">
              {t("scanLost", { count: scan.lost_ranked })}
              {scan.lost_total > scan.lost_ranked &&
                t("scanOf", { total: f.whole(scan.lost_total) })}
            </span>
            <span className="ml-auto">
              <ScanState scan={scan} t={t} />
            </span>
          </Link>
          <span className="flex w-full gap-2 pb-3 pl-4 sm:w-auto sm:pb-0 sm:pl-0">
            {scan.visibility === "public" && (
              <ConfirmButton
                label={t("unpublish")}
                hint={t("unpublishHint")}
                confirmText={t("confirmAgain")}
                run={() => act(scan, "unpublish")}
              />
            )}
            <ConfirmButton
              label={t("delete")}
              hint={t("deleteHint")}
              confirmText={t("confirmAgain")}
              run={() => act(scan, "delete")}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

function PotentialTop({ top, retry, t }: { top: Top; retry: () => void; t: Text }) {
  if (top.status === "idle" || top.status === "loading") {
    return <Rows />;
  }
  if (top.status === "error") {
    return (
      <Message
        title={t("topFailed")}
        action={
          <button type="button" className="btn-small" onClick={retry}>
            {t("tryAgain")}
          </button>
        }
      />
    );
  }
  return <Message title={t("noTopTitle")}>{t("noTop")}</Message>;
}

function Profile({ id, scan }: { id: string; scan: string | null }) {
  const t = useSection("profile");
  const fixedText = useSection("progress");
  const f = useFormat();
  const { me, ready } = useAuth();
  const owner = isOwner(me, id);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [own, setOwn] = useState<OwnScan[] | null>(null);
  const location = useLocation();
  const [view, setView] = useState<View | null>(() => {
    const asked = (location.state as { view?: View } | null)?.view;
    return asked === "scans" || asked === "lost" ? asked : null;
  });
  const [source, setSource] = useState<"scan" | "restored">("scan");
  const [lostMode, setLostMode] = useState<LostMode>("lost");
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const [top, setTop] = useState<Top>({ status: "idle" });
  const [sort, setSort] = useState<"pp" | "gap">("pp");
  const [version, setVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<Progress | "loading" | "failed">("loading");
  const [fixes, setFixes] = useState<Fix[]>([]);
  const [fixesBusy, setFixesBusy] = useState(false);
  const loadingFixes = useRef(false);
  const navigate = useNavigate();
  const shown = useRef(false);
  const pages = useRef(new Map<string, ScanPage>());
  const topRequest = useRef<Promise<Found> | null>(null);
  const gap = sort === "gap";
  const [statuses, setStatuses] = useState<ReadonlySet<LostStatus>>(() => new Set(LOST_STATUSES));
  const picked = LOST_STATUSES.filter((status) => statuses.has(status)).join(",");
  const toggleStatus = (status: LostStatus) =>
    setStatuses(
      (current) => new Set(LOST_STATUSES.filter((each) => current.has(each) !== (each === status)))
    );

  const fetchTop = useCallback(() => {
    if (!topRequest.current) {
      const ask = (query: {
        offset: number;
        limit: number;
        potential?: boolean;
        extras?: boolean;
      }) => (scan ? api.scan(scan, query) : api.player(id, query));
      const request = ask({ offset: 0, limit: 100, potential: true, extras: true }).then(
        async (found) => {
          const more =
            found.total_count > 100 ? (await ask({ offset: 100, limit: 100 })).lost_scores : [];
          return {
            rows: found.potential_top ?? [],
            online: found.online_top ?? [],
            lost: [...found.lost_scores, ...more].map(asLost),
            extras: found.extras ?? [],
          };
        }
      );
      topRequest.current = request;
      request.catch(() => {
        if (topRequest.current === request) {
          topRequest.current = null;
        }
      });
    }
    return topRequest.current;
  }, [id, scan]);

  useEffect(() => {
    const keyOf = (sorted: boolean) => `${version}:${sorted ? "gap" : "pp"}:${picked}`;
    const show = (page: ScanPage) => {
      const apply = () => setLoad({ status: "ready", page, rows: page.lost_scores });
      if (shown.current) {
        smoothly(apply);
      } else {
        apply();
      }
      shown.current = true;
    };
    const cached = pages.current.get(keyOf(gap));
    if (cached) {
      show(cached);
      return;
    }
    const controller = new AbortController();
    const ask = (sorted: boolean) => {
      const query = { offset: 0, limit: PAGE, gap: sorted, statuses: statusesOf(picked) };
      return scan
        ? api.scan(scan, query, controller.signal)
        : api.player(id, query, controller.signal);
    };
    track(ask(gap)).then(
      (page) => {
        pages.current.set(keyOf(gap), page);
        show(page);
        if (!pages.current.has(keyOf(!gap))) {
          ask(!gap).then(
            (other) => pages.current.set(keyOf(!gap), other),
            () => undefined
          );
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setLoad({
            status: error instanceof ApiError && error.status === 404 ? "missing" : "error",
          });
        }
      }
    );
    return () => controller.abort();
  }, [id, scan, gap, version, picked]);

  useEffect(() => {
    if (!owner) {
      return;
    }
    const controller = new AbortController();
    api.ownScans(controller.signal).then(
      (scans) => setOwn(scans),
      () => {
        if (!controller.signal.aborted) {
          setOwn([]);
        }
      }
    );
    return () => controller.abort();
  }, [owner, version]);

  const act = async (target: OwnScan, action: Action) => {
    setFailed(false);
    try {
      await (action === "unpublish" ? api.unpublishOwn(target.id) : api.deleteOwn(target.id));
    } catch {
      setFailed(true);
      return;
    }
    if (action === "delete" && scan === target.id) {
      navigate(`/u/${encodeURIComponent(id)}`, { replace: true, state: { view: "scans" } });
    }
    setVersion((value) => value + 1);
  };

  const openView = (next: View) => {
    setView(next);
    if (next === "unranked") {
      loadTop();
    }
  };

  const loadTop = () => {
    if (top.status === "loading" || top.status === "ready") {
      return;
    }
    setTop({ status: "loading" });
    track(fetchTop()).then(
      (found) => setTop({ status: "ready", ...found }),
      () => setTop({ status: "error" })
    );
  };

  const openLost = (mode: LostMode) => {
    setLostMode(mode);
    if (mode === "top") {
      loadTop();
    }
  };

  const page = load.status === "ready" ? load.page : null;
  const name =
    page?.metadata.user_identifier ?? (owner ? me.username : /^\d+$/.test(id) ? null : id);
  const userId = page?.metadata.user_id ?? (owner ? me.id : /^\d+$/.test(id) ? Number(id) : null);
  useTitle(name ?? undefined);
  const early = scan === null && /^\d+$/.test(id) ? Number(id) : null;
  const progressId = page?.metadata.user_id ?? early;
  const title = bestPlace(page?.hall_places);
  const latest = page !== null && progressId !== null && page.hall_rank != null;
  const wanted = page === null ? early !== null : latest;

  useEffect(() => {
    if (!wanted || progressId === null) {
      return;
    }
    const controller = new AbortController();
    api.progress(progressId, 0, FIX_PAGE, controller.signal).then(
      (next) => {
        setProgress(next);
        setFixes(next.fixes);
      },
      () => {
        if (!controller.signal.aborted) {
          setProgress("failed");
          setFixes([]);
        }
      }
    );
    return () => controller.abort();
  }, [wanted, progressId, version]);

  const moreFixes = () => {
    if (progressId === null || loadingFixes.current) {
      return;
    }
    loadingFixes.current = true;
    setFixesBusy(true);
    track(api.progress(progressId, fixes.length, FIX_PAGE))
      .then(
        (next) =>
          setFixes((current) => [
            ...current,
            ...next.fixes.filter(
              (fix) => !current.some((known) => known.beatmap_id === fix.beatmap_id)
            ),
          ]),
        () => undefined
      )
      .finally(() => {
        loadingFixes.current = false;
        setFixesBusy(false);
      });
  };
  const tracked = latest && typeof progress === "object" ? progress : null;
  const banded = latest && progress !== "failed" && tracked?.total !== 0;

  const showMore = async () => {
    if (load.status !== "ready") {
      return;
    }
    setMore("loading");
    try {
      const offset = load.rows.length;
      const query = { offset, limit: PAGE, gap, statuses: statusesOf(picked) };
      const next = await track(scan ? api.scan(scan, query) : api.player(id, query));
      setLoad({ status: "ready", page: load.page, rows: [...load.rows, ...next.lost_scores] });
      setMore("idle");
    } catch {
      setMore("error");
    }
  };

  const scanned = page ? shownHistory(page) : null;
  const restored = page ? restoredHistory(page) : null;
  const reconstructed = Boolean(restored && (!scanned || source === "restored"));
  const history = reconstructed ? restored : scanned;
  const currentView: View = view ?? (history ? "milestones" : "lost");
  const tabs: { id: View; label: string }[] = [];
  if (history) {
    tabs.push({ id: "milestones", label: t("milestones.tab") });
  }
  const extrasCount = page?.extras_count ?? page?.extras?.length ?? 0;
  if (extrasCount > 0) {
    tabs.push({ id: "unranked", label: t("unranked.tab") });
  }
  tabs.push({ id: "lost", label: t("tool.lostTab") });
  const lostModes: { id: LostMode; label: string }[] = [
    {
      id: "lost",
      label: page
        ? `${t("tool.lostPlays")} · ${f.whole(page.summary_stats.lost_scores_total)}`
        : t("tool.lostPlays"),
    },
  ];
  if (page) {
    lostModes.push({
      id: "top",
      label:
        top.status === "ready" && top.rows.length > 0
          ? `${t("tool.top")} · ${f.whole(top.rows.length)}`
          : t("tool.top"),
    });
  }
  if (banded) {
    lostModes.push({
      id: "fixed",
      label: tracked
        ? `${fixedText("tabFixed")} · ${f.whole(tracked.fixed)}`
        : fixedText("tabFixed"),
    });
  }
  const lostPool =
    top.status === "ready" ? [...top.rows.filter((row) => row.lost), ...top.lost] : [];
  if (owner) {
    tabs.push({ id: "scans", label: own ? `${t("tabScans")} · ${own.length}` : t("tabScans") });
  }
  const viewing = owner && own ? own.find((item) => item.id === scan) : undefined;

  if (load.status === "missing" && !owner && ready) {
    return (
      <PageShell>
        <Cover />
        <Sheet>
          {userId !== null && (
            <div className="flex flex-col items-center gap-2 pt-6">
              <Avatar id={userId} name="" size={88} square />
              <a href={`https://osu.ppy.sh/users/${userId}`} target="_blank" rel="noreferrer" className="link text-sm">
                {t("osuProfile")}
              </a>
            </div>
          )}
          <Message
            title={t("noScanTitle")}
            action={
              <>
                {!me && (
                  <a href={LOGIN_URL} onClick={rememberPage} className="btn-login">
                    {t("logIn")}
                  </a>
                )}
                <Link to="/rankings" className="btn-small px-4 py-2">
                  Hall of Copium
                </Link>
                {!me && <Consent className="basis-full" />}
              </>
            }
          >
            {me ? t("noScanOther") : t("noScan")}
          </Message>
        </Sheet>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Cover tall />
      <Sheet>
        <div className="relative z-10 flex flex-wrap items-end gap-x-3 gap-y-2 pt-1 sm:gap-x-5">
          <div className="-mt-[54px] shrink-0 sm:-mt-[84px]">
            <span className="sm:hidden">
              <Avatar
                id={userId}
                name={name ?? ""}
                size={80}
                square
                className="border-4 border-card"
              />
            </span>
            <span className="hidden sm:block">
              <Avatar
                id={userId}
                name={name ?? ""}
                size={124}
                square
                className="border-4 border-card"
              />
            </span>
          </div>
          <div className="min-w-0 flex-1 pb-1.5 pr-20 sm:pr-24">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 title={name ?? undefined} className="truncate text-xl sm:text-4xl">
                {name ?? (
                  <span
                    aria-hidden
                    className="inline-block h-[0.8em] w-40 animate-pulse rounded-lg bg-btn align-middle sm:w-56"
                  />
                )}
              </h1>
              {title && !viewing && userId && <HallTitle title={title} me={String(userId)} />}
            </div>
            {page?.metadata.analysis_timestamp && (
              <p className="mt-1 text-xs text-meta">
                {t("scannedOn", { date: f.day(page.metadata.analysis_timestamp) })}
              </p>
            )}
          </div>
          {userId && (
            <Link
              to={`/pictures/${userId}`}
              aria-label={t("pictures")}
              title={t("pictures")}
              className="absolute right-11 top-2 grid h-9 w-9 place-items-center rounded-full bg-btn text-lbl transition-colors hover:bg-acc hover:text-white"
            >
              <ImageIcon aria-hidden size={18} />
            </Link>
          )}
          {userId && (
            <a
              href={`https://osu.ppy.sh/users/${userId}`}
              target="_blank"
              rel="noreferrer"
              aria-label={t("osuProfile")}
              title={t("osuProfile")}
              className="absolute right-0 top-2 grid h-9 w-9 place-items-center rounded-full bg-btn text-lbl transition-colors hover:bg-osu hover:text-white"
            >
              <span aria-hidden className="osu-cookie h-7 w-7" />
            </a>
          )}
        </div>

        {viewing?.visibility === "private" && (
          <p className="mt-5 rounded-xl bg-btn px-4 py-3 text-muted">
            {t("privateNote")}{" "}
            <Link to={`/u/${encodeURIComponent(id)}`} className="link">
              {t("backToPublished")}
            </Link>
          </p>
        )}

        {page && <Summary page={page} />}
        {owner && !restored && page?.coverage && page.coverage.kind !== "full" && !page.hall_places?.reworks && !viewing && (
          <p className="mt-2 text-sm text-muted">
            {t("milestones.restoreHint")}{" "}
            <Link to="/faq#restore" className="link">{t("milestones.restoreLink")}</Link>
          </p>
        )}
        {banded && <Band progress={tracked ?? "loading"} />}

        <div className="mt-2">
          <Tabs label={t("tabsLabel")} tabs={tabs} active={currentView} onChange={openView} />
        </div>

        {currentView === "lost" && lostModes.length > 1 && (
          <FadeIn show={currentView}>
            <div className="flex flex-wrap items-center gap-2 pt-4">
              <Modes
                label={t("tool.lostTab")}
                value={lostMode}
                onChange={openLost}
                options={lostModes}
              />
              {lostMode === "top" && (
                <Hint label={t("tool.topAbout")} text={t("tool.lostTopHint")} />
              )}
            </div>
          </FadeIn>
        )}

        <FadeIn show={`${currentView}-${lostMode}`}>
          {currentView === "scans" &&
            owner &&
            (own ? (
              <>
                <ScansChart scans={own} />
                {failed && <p className="pt-3 text-sm text-down">{t("actionFailed")}</p>}
                <OwnScans id={id} scans={own} current={scan} act={act} t={t} />
              </>
            ) : (
              <Rows count={3} />
            ))}

          {currentView === "lost" &&
            lostMode === "fixed" &&
            (tracked ? (
              <FixedTable
                fixes={fixes}
                total={tracked.fixes_total}
                more={moreFixes}
                busy={fixesBusy}
              />
            ) : progress === "failed" ? (
              <Message title={t("loadFailedTitle")}>{t("loadFailed")}</Message>
            ) : (
              <Rows count={3} />
            ))}

          {currentView === "milestones" && history && (
            <>
              {restored && scanned && (
                <div className="pt-4">
                  <Modes<"scan" | "restored">
                    label={t("milestones.tab")}
                    value={source}
                    onChange={setSource}
                    options={[
                      { id: "scan", label: t("milestones.sourceScan") },
                      { id: "restored", label: t("milestones.sourceRestore") },
                    ]}
                  />
                </div>
              )}
              <Milestones key={reconstructed ? "restored" : "scan"} history={history} />
            </>
          )}
          {currentView === "lost" &&
            lostMode === "top" &&
            page &&
            (top.status === "ready" ? (
              <LostTop rows={top.rows} />
            ) : (
              <PotentialTop top={top} retry={loadTop} t={t} />
            ))}
          {currentView === "unranked" &&
            extrasCount > 0 &&
            page &&
            (top.status === "ready" ? (
              <UnrankedPp
                extras={top.extras}
                online={top.online.length > 0 ? top.online : null}
                lost={lostPool}
                currentPp={page.summary_stats.current_pp}
                waiting={<PotentialTop top={top} retry={loadTop} t={t} />}
              />
            ) : (
              <PotentialTop top={top} retry={loadTop} t={t} />
            ))}

          {currentView === "lost" && lostMode === "lost" && (
            <>
              {load.status === "loading" && <Rows />}
              {load.status === "error" && (
                <Message title={t("loadFailedTitle")}>{t("loadFailed")}</Message>
              )}
              {load.status === "missing" && owner && (
                <Message
                  title={scan ? t("goneTitle") : t("nothingTitle")}
                  action={
                    <button type="button" className="btn-small" onClick={() => openView("scans")}>
                      {t("tabScans")}
                    </button>
                  }
                >
                  {scan ? t("gone") : t("nothing")}
                </Message>
              )}
              {load.status === "ready" && (
                <>
                  <StatusTicks
                    counts={load.page.summary_stats.lost_by_status}
                    on={statuses}
                    toggle={toggleStatus}
                  />
                  {load.rows.length === 0 && statuses.size < LOST_STATUSES.length ? (
                    <Message title={t("nothingTicked")}>{t("nothingTickedText")}</Message>
                  ) : load.rows.length === 0 ? (
                    <Message title={t("noLostTitle")}>{t("noLost")}</Message>
                  ) : (
                    <ScoreTable
                      rows={load.rows}
                      toolbar={
                        <div className="flex justify-end pb-3">
                          <ModeSwitch
                            value={sort}
                            label={t("sortLabel")}
                            onChange={setSort}
                            options={[
                              { id: "pp", label: t("byPp") },
                              { id: "gap", label: t("byGap") },
                            ]}
                          />
                        </div>
                      }
                    />
                  )}
                  {load.rows.length < load.page.total_count && (
                    <div className="mt-4 text-center">
                      <button
                        type="button"
                        className="btn-small px-5 py-2"
                        disabled={more === "loading"}
                        onClick={showMore}
                      >
                        {more === "loading"
                          ? t("loading")
                          : more === "error"
                            ? t("tryAgain")
                            : t("showMore")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </FadeIn>
      </Sheet>
    </PageShell>
  );
}

export default function ProfileRoute() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const scan = params.get("scan");
  return <Profile key={`${id}/${scan ?? ""}`} id={id} scan={scan} />;
}
