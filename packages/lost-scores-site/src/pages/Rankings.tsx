import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import HallList, { HallTabs } from "@/components/HallList";
import { Cover, CoverTitle, PageShell, Sheet } from "@/components/Layout";
import ModeSwitch from "@/components/ModeSwitch";
import ScoreTable from "@/components/ScoreTable";
import SourceTicks from "@/components/SourceTicks";
import { Message, Rows } from "@/components/States";
import { api, type Hall, type Plays, type RankingRow } from "@/lib/api";
import { FEATURED } from "@/lib/featured";
import { hasPlays, homeOf, isSoon, linkTo, movedTo, pastEnd, TOPS, viewOf, type HallView } from "@/lib/hall";
import { useSection, type SectionKey, type Words } from "@/lib/i18n";
import { track } from "@/lib/progress";
import { smoothly } from "@/lib/smooth";
import { useTitle } from "@/lib/title";

const SIZE = 50;

type Text = Words<"hall">;

type Load<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error" };

function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, key: string): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(load);
  const shown = useRef(false);
  latest.current = load;
  useEffect(() => {
    const controller = new AbortController();
    setState((current) => (current.status === "ready" ? current : { status: "loading" }));
    track(latest.current(controller.signal)).then(
      (data) => {
        const show = () => setState({ status: "ready", data });
        if (shown.current) {
          smoothly(show);
        } else {
          show();
        }
        shown.current = true;
      },
      () => {
        if (!controller.signal.aborted) {
          setState({ status: "error" });
        }
      },
    );
    return () => controller.abort();
  }, [key, attempt]);
  return [state, () => setAttempt((current) => current + 1)];
}

function Pages({ view, total, t }: { view: HallView; total: number; t: Text }) {
  const { page } = view;
  const last = Math.max(1, Math.ceil(total / SIZE));
  if (last === 1) {
    return null;
  }
  const to = (target: number) => linkTo({ ...view, page: target, me: null });
  const shown = [...new Set([1, page - 1, page, page + 1, last])].filter((value) => value >= 1 && value <= last).sort((a, b) => a - b);
  const button = "grid h-9 min-w-9 place-items-center rounded-lg px-2 text-sm font-medium transition-colors";
  return (
    <nav aria-label={t("pageOf", { page })} className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 && (
        <Link to={to(page - 1)} aria-label={t("previous")} className={`${button} text-muted hover:bg-btn hover:text-lbl`}>
          <ChevronLeft aria-hidden size={18} />
        </Link>
      )}
      {shown.map((value, index) => (
        <span key={value} className="flex items-center gap-1.5">
          {index > 0 && value - shown[index - 1] > 1 && <span className="px-1 text-muted">…</span>}
          <Link
            to={to(value)}
            aria-label={t("pageOf", { page: value })}
            aria-current={value === page ? "page" : undefined}
            className={`${button} ${value === page ? "bg-acc/20 text-lbl" : "text-muted hover:bg-btn hover:text-lbl"}`}
          >
            {value}
          </Link>
        </span>
      ))}
      {page < last && (
        <Link to={to(page + 1)} aria-label={t("next")} className={`${button} text-muted hover:bg-btn hover:text-lbl`}>
          <ChevronRight aria-hidden size={18} />
        </Link>
      )}
    </nav>
  );
}

function Find({ t }: { t: Text }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wanted = name.trim();
    if (wanted) {
      navigate(`/u/${encodeURIComponent(wanted)}`);
    }
  };
  return (
    <form role="search" onSubmit={submit} className="flex h-10 w-full items-center gap-1 rounded-xl bg-field pl-3.5 pr-1 ring-1 ring-divider focus-within:ring-acc sm:w-64">
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t("find")}
        aria-label={t("find")}
        maxLength={32}
        className="min-w-0 flex-1 bg-transparent text-lbl outline-none placeholder:text-muted"
      />
      <button type="submit" aria-label={t("open")} className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-btn hover:text-lbl">
        <Search aria-hidden size={17} />
      </button>
    </form>
  );
}

function Failed({ t, retry }: { t: Text; retry: () => void }) {
  return (
    <Message
      title={t("failedTitle")}
      action={
        <button type="button" className="btn-small" onClick={retry}>
          {t("tryAgain")}
        </button>
      }
    >
      {t("failed")}
    </Message>
  );
}

function Nobody({ view, t }: { view: HallView; t: Text }) {
  return view.known ? (
    <Message title={t("noKnownTitle")}>{t("noKnown")}</Message>
  ) : (
    <Message
      title={t("emptyTitle")}
      action={
        <Link to="/download" className="btn-small">
          {t("get")}
        </Link>
      }
    >
      {t("empty")}
    </Message>
  );
}

async function wellKnown(view: HallView, signal: AbortSignal): Promise<Hall> {
  const answers = await Promise.allSettled([api.players(view, FEATURED, signal), api.notable(view, signal)]);
  const found = new Map<number, RankingRow>();
  for (const answer of answers) {
    if (answer.status === "fulfilled") {
      for (const row of answer.value.rows) {
        found.set(row.user_id, row);
      }
    }
  }
  if (answers.every((answer) => answer.status === "rejected")) {
    throw new Error("no answer");
  }
  const rows = [...found.values()].sort((a, b) => a.place - b.place);
  return { total: rows.length, rows };
}

function useOwnPlace(view: HallView): void {
  const navigate = useNavigate();
  const { me } = view;
  const at = linkTo({ ...view, me: null });
  useEffect(() => {
    if (!me || view.gained) {
      return;
    }
    const controller = new AbortController();
    api.player(me, { offset: 0, limit: 1 }, controller.signal).then(
      (found) => {
        const home = homeOf(found.hall_places, view.top);
        const target = home ? linkTo({ top: home.top, page: Math.ceil(home.place / SIZE) }) : at;
        if (target !== at) {
          navigate(linkTo({ top: home?.top ?? view.top, page: home ? Math.ceil(home.place / SIZE) : view.page, me }), { replace: true });
        }
      },
      () => undefined,
    );
    return () => controller.abort();
  }, [me, at, view.gained, view.top, view.page, navigate]);
}

function PlayersView({ view, t }: { view: HallView; t: Text }) {
  useOwnPlace(view);
  const [load, retry] = useLoad<{ hall: Hall; view: HallView }>(
    async (signal) => ({ view, hall: await (view.known ? wellKnown(view, signal) : api.rankings(view, (view.page - 1) * SIZE, SIZE, signal)) }),
    linkTo({ ...view, me: null }),
  );
  const ready = load.status === "ready";
  useEffect(() => {
    if (ready) {
      void Promise.allSettled(TOPS.filter((top) => top !== view.top && !isSoon(top)).map((top) => api.rankings({ top, gained: false }, 0, SIZE)));
    }
  }, [ready, view.top]);
  const back = load.status === "ready" ? pastEnd(load.data.view, load.data.hall.rows.length) : null;
  if (back !== null) {
    return <Navigate to={back} replace />;
  }
  return (
    <>
      {load.status === "loading" && <Rows />}
      {load.status === "error" && <Failed t={t} retry={retry} />}
      {load.status === "ready" && load.data.hall.rows.length === 0 && <Nobody view={load.data.view} t={t} />}
      {load.status === "ready" && load.data.hall.rows.length > 0 && (
        <>
          <HallList rows={load.data.hall.rows} view={{ ...load.data.view, me: view.me }} />
          {!load.data.view.known && <Pages view={load.data.view} total={load.data.hall.total} t={t} />}
        </>
      )}
    </>
  );
}

function PlaysView({ view, t }: { view: HallView; t: Text }) {
  const { top, page, replay } = view;
  const [load, retry] = useLoad<Plays>((signal) => api.plays(top, (page - 1) * SIZE, SIZE, replay, signal), linkTo(view));
  const back = load.status === "ready" ? pastEnd(view, load.data.rows.length) : null;
  if (back !== null) {
    return <Navigate to={back} replace />;
  }
  return (
    <>
      {load.status === "loading" && <Rows />}
      {load.status === "error" && <Failed t={t} retry={retry} />}
      {load.status === "ready" && load.data.rows.length === 0 && <Message title={t("noPlaysTitle")}>{replay ? t("noReplays") : t("noPlays")}</Message>}
      {load.status === "ready" && load.data.rows.length > 0 && (
        <>
          <ScoreTable rows={load.data.rows} kind="plays" />
          <Pages view={view} total={load.data.total} t={t} />
        </>
      )}
    </>
  );
}

function about({ top, plays, known }: HallView): SectionKey<"hall"> {
  if (known) {
    return "aboutKnown";
  }
  return plays && top !== "reworks" ? `aboutPlays.${top}` : `about.${top}`;
}

function Toolbar({ view, t }: { view: HallView; t: Text }) {
  const navigate = useNavigate();
  const [filter, on, flipped]: ["known" | "replay", boolean, Partial<HallView>] = view.plays ? ["replay", view.replay, { replay: !view.replay }] : ["known", view.known, { known: !view.known }];
  const go = (change: Partial<HallView>) => navigate(linkTo({ ...view, page: 1, me: null, ...change }));
  const ticked = new Set(on ? [filter] : []);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 pt-4">
      <p className="max-w-2xl text-sm text-muted">
        {t(about(view))}
        {view.top === "reworks" && !view.known && (
          <> {t("missingReplays")} <Link className="link" to="/faq#restore">{t("restoreLink")}</Link></>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {(!view.plays || view.top === "lost") && <SourceTicks label={t("filters")} options={[{ id: filter, label: t(view.plays ? "withReplay" : "known") }]} on={ticked} toggle={() => go(flipped)} />}
        {view.top === "reworks" && (
          <ModeSwitch
            value={view.gained ? "gained" : "lost"}
            label={t("order")}
            onChange={(next) => go({ gained: next === "gained" })}
            options={[
              { id: "lost", label: t("mostLost") },
              { id: "gained", label: t("mostGained") },
            ]}
          />
        )}
        {hasPlays(view.top) && (
          <ModeSwitch
            value={view.plays ? "plays" : "players"}
            label={t("what")}
            onChange={(next) => go({ plays: next === "plays", known: false, replay: false })}
            options={[
              { id: "players", label: t("players") },
              { id: "plays", label: t("plays") },
            ]}
          />
        )}
      </div>
    </div>
  );
}

export default function Rankings() {
  const t = useSection("hall");
  useTitle("Hall of Copium");
  const { top } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const moved = movedTo(top, params);
  if (moved !== null) {
    return <Navigate to={moved} replace />;
  }
  const view = viewOf(top, params);
  return (
    <PageShell>
      <Cover>
        <CoverTitle title="Hall of Copium" subtitle={t("subtitle")} />
      </Cover>
      <Sheet>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1">
            <HallTabs active={view.top} onChange={(next) => navigate(linkTo({ top: next }))} />
          </div>
          <div className="sm:pb-2">
            <Find t={t} />
          </div>
        </div>
        {isSoon(view.top) ? (
          <Message title={t("soonTitle")}>{t(view.top === "loved" ? "soonAbout.loved" : "soonAbout.unranked")}</Message>
        ) : (
          <>
            <Toolbar view={view} t={t} />
            {view.plays ? <PlaysView key={view.top} view={view} t={t} /> : <PlayersView key={view.top} view={view} t={t} />}
          </>
        )}
      </Sheet>
    </PageShell>
  );
}
