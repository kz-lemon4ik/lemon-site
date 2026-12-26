import { ChevronDown, ExternalLink, UserRound } from "lucide-react";
import { useCallback, useEffect, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import Avatar from "@/components/Avatar";
import ConfirmButton from "@/components/ConfirmButton";
import { Cover, CoverTitle, PageShell, Sheet } from "@/components/Layout";
import { Message, Rows } from "@/components/States";
import Tabs from "@/components/Tabs";
import {
  admin,
  type AdminAccount,
  type AdminAccountDetail,
  type AdminAccounts,
  type AdminList,
  type AdminLogEntry,
  type AdminNote,
  type AdminOverview,
  type AdminRestore,
  type AdminRow,
  type AdminSiteScans,
} from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection, type Words } from "@/lib/i18n";
import { useTitle } from "@/lib/title";
import NotFound from "@/pages/NotFound";

type Text = Words<"admin">;
type View = "all" | "waiting" | "flagged" | "hidden";
type Detail = Awaited<ReturnType<typeof admin.scan>>;
type Action = "hidden" | "rejected" | "verified" | "unverified" | "recheck" | "replays";
type Tab = "accounts" | "scans" | "site" | "restore" | "log";

const VIEWS: View[] = ["all", "waiting", "flagged", "hidden"];
const COLUMNS =
  "grid-cols-[minmax(0,1fr)_6rem] md:grid-cols-[minmax(0,1.4fr)_7rem_6.5rem_6.5rem_6.5rem_4rem]";
const ACCOUNT_COLUMNS =
  "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.4fr)_8rem_8rem_6rem_10rem_14rem]";

const stop = (event: MouseEvent) => event.stopPropagation();

function onKeys(toggle: () => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      toggle();
    }
  };
}

function PlayerName({
  id,
  name,
  page,
  t,
}: {
  id: number;
  name: string;
  page: string | null;
  t: Text;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <a
        href={`https://osu.ppy.sh/users/${id}`}
        target="_blank"
        rel="noreferrer"
        title={t("osuProfile")}
        onClick={stop}
        className="truncate font-medium text-lbl hover:underline"
      >
        {name}
      </a>
      {page && (
        <Link
          to={page}
          title={t("sitePage")}
          aria-label={t("sitePage")}
          onClick={stop}
          className="shrink-0 text-meta transition-colors hover:text-acc"
        >
          <UserRound aria-hidden size={14} />
        </Link>
      )}
    </span>
  );
}

function shown(visibility: string, status: string): boolean {
  return visibility === "public" && status !== "hidden" && status !== "rejected";
}

function StatusChip({ status }: { status: string }) {
  const look: Record<string, string> = {
    verified: "bg-up/10 text-up",
    unverified: "bg-btn text-meta",
    hidden: "bg-down/10 text-down",
    rejected: "bg-down/20 text-down",
  };
  return <span className={`chip ${look[status] ?? "bg-btn text-meta"}`}>{status}</span>;
}

function VerdictChip({ verdict }: { verdict: string | null }) {
  if (!verdict) {
    return <span className="chip bg-btn text-meta">—</span>;
  }
  const look =
    verdict === "passed"
      ? "bg-up/10 text-up"
      : verdict === "flagged"
        ? "bg-gold/15 text-gold"
        : "bg-down/10 text-down";
  return <span className={`chip ${look}`}>{verdict}</span>;
}

function checkHint(code: string, t: Text) {
  if (code === "no_overwrite" || code === "kept_differs") return t("hintOverwrite");
  if (code === "still_online") return t("hintOnline");
  if (code === "online_bonus") return t("hintBonus");
  if (code.startsWith("profile_") || code.startsWith("online_")) return t("hintProfile");
  if (code.startsWith("top_") || code === "counted_low") return t("hintTop");
  return t("hintMap");
}

function Notes({ notes, t, player }: { notes: AdminNote[]; t: Text; player: number }) {
  if (notes.length === 0) {
    return <p className="text-sm text-meta">{t("noNotes")}</p>;
  }
  return (
    <ul className="space-y-1.5 text-sm">
      {notes.map((note, index) => (
        <li key={`${note.code}-${index}`} className="flex gap-2">
          <span
            className={`chip shrink-0 ${note.flag ? "bg-down/10 text-down" : "bg-btn text-meta"}`}
          >
            {note.flag ? t("flagNote") : t("infoNote")}
          </span>
          <span className="min-w-0 text-ink">
            <span className="font-mono text-xs text-meta">{note.code}</span> {note.detail}
            <span className="mt-1 block text-xs text-muted">
              {checkHint(note.code, t)}{" "}
              <a className="link" href={note.beatmap_id ? `https://osu.ppy.sh/beatmaps/${note.beatmap_id}` : `https://osu.ppy.sh/users/${player}/osu`} target="_blank" rel="noreferrer">
                {note.beatmap_id ? t("openMap") : t("openProfile")}
              </a>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function ScanDetail({ id, t, changed }: { id: string; t: Text; changed: () => void }) {
  const f = useFormat();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const load = useCallback(() => {
    void admin.scan(id).then(setDetail, () => setMessage(t("failed")));
  }, [id, t]);
  useEffect(load, [load]);
  if (!detail) {
    return <Rows count={2} />;
  }
  const run = (action: Action) => async () => {
    try {
      if (action === "recheck") {
        await admin.recheck(id);
      } else if (action === "replays") {
        await admin.replays(id);
      } else {
        await admin.status(id, action);
      }
      setMessage(t("done"));
      load();
      changed();
    } catch {
      setMessage(t("failed"));
    }
  };
  const actions: Action[] = ["hidden", "rejected", "verified", "unverified", "recheck"];
  if (detail.replays > 0) {
    actions.push("replays");
  }
  return (
    <div className="space-y-4 rounded-b-lg bg-row-hi px-4 pb-4 pt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-meta">
        <span>
          {detail.attempts !== null ? t("attempts", { count: detail.attempts }) : t("notChecked")}
        </span>
        {detail.checked_at && (
          <span>{t("checkedAt", { when: f.ago(detail.checked_at * 1000) })}</span>
        )}
        <span>{t("appFormula", { app: detail.app, formula: detail.formula })}</span>
        {detail.previous_names.length > 0 && (
          <span>{t("previous", { names: detail.previous_names.join(", ") })}</span>
        )}
        <Link
          to={`/u/${detail.osu_id}?scan=${detail.id}`}
          className="link inline-flex items-center gap-1"
        >
          {t("open")}
          <ExternalLink aria-hidden size={13} />
        </Link>
      </div>
      <Notes notes={detail.notes} t={t} player={detail.osu_id} />
      <div className="flex flex-wrap items-center gap-2">
        {actions
          .filter((action) => action !== detail.status)
          .map((action) => (
            <ConfirmButton
              key={action}
              label={t(`actions.${action}`)}
              confirmText={t("confirm")}
              run={run(action)}
            />
          ))}
        {message && <span className="text-sm text-meta">{message}</span>}
      </div>
    </div>
  );
}

function ScanRow({
  row,
  open,
  toggle,
  t,
  changed,
}: {
  row: AdminRow;
  open: boolean;
  toggle: () => void;
  t: Text;
  changed: () => void;
}) {
  const f = useFormat();
  return (
    <li className="overflow-hidden rounded-lg bg-row">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={onKeys(toggle)}
        className={`grid w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-btn ${COLUMNS}`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Avatar id={row.osu_id} name={row.username} size={32} />
          <span className="min-w-0">
            <PlayerName
              id={row.osu_id}
              name={row.username}
              page={shown(row.visibility, row.status) ? `/u/${row.osu_id}?scan=${row.id}` : null}
              t={t}
            />
            <span className="block text-xs text-meta">
              {f.day((row.published_at ?? row.created_at) * 1000)}
            </span>
          </span>
        </span>
        <span className="hidden text-sm text-meta md:block">{f.day(row.made_at * 1000)}</span>
        <span className="text-right font-semibold text-down md:text-left">
          {row.lost_pp !== null ? f.lostPp(row.lost_pp) : "—"}
        </span>
        <span className="hidden md:block">
          <StatusChip status={row.status} />
        </span>
        <span className="hidden md:block">
          <VerdictChip verdict={row.verdict} />
        </span>
        <span className="hidden text-sm tabular-nums text-ink md:block">{row.notes}</span>
      </div>
      {open && <ScanDetail id={row.id} t={t} changed={changed} />}
    </li>
  );
}

function Scans({ t }: { t: Text }) {
  const [view, setView] = useState<View>("all");
  const [list, setList] = useState<AdminList | "error" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    admin.scans(view, 0, controller.signal).then(setList, () => {
      if (!controller.signal.aborted) {
        setList("error");
      }
    });
    return () => controller.abort();
  }, [view, version]);
  const changed = useCallback(() => setVersion((value) => value + 1), []);
  return (
    <div className="pt-4">
      {list && list !== "error" && (
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-meta">
          <span>
            <span className="font-semibold text-lbl">{list.summary.published}</span>{" "}
            {t("published")}
          </span>
          <span>
            <span className="font-semibold text-lbl">{list.summary.waiting}</span> {t("waiting")}
          </span>
          <span>
            <span className="font-semibold text-lbl">{list.summary.flagged}</span> {t("flagged")}
          </span>
          <span>
            <span
              className={`font-semibold ${(list.summary.flagged_waiting ?? 0) > 0 ? "text-down" : "text-lbl"}`}
            >
              {list.summary.flagged_waiting ?? 0}
            </span>{" "}
            {t("flaggedWaiting")}
          </span>
          <span>
            <span className="font-semibold text-lbl">{list.summary.hidden}</span> {t("hidden")}
          </span>
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={item === view}
            onClick={() => {
              setView(item);
              setOpen(null);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${item === view ? "bg-acc/20 text-lbl" : "text-muted hover:bg-btn hover:text-lbl"}`}
          >
            {t(`views.${item}`)}
          </button>
        ))}
      </div>
      {list === null && <Rows count={4} />}
      {list === "error" && (
        <Message
          title={t("loadFailed")}
          action={
            <button type="button" className="btn-small" onClick={changed}>
              {t("tryAgain")}
            </button>
          }
        />
      )}
      {list && list !== "error" && list.rows.length === 0 && <Message title={t("noScans")} />}
      {list && list !== "error" && list.rows.length > 0 && (
        <>
          <div className={`hidden gap-3 px-4 pb-1 pt-4 text-xs text-meta md:grid ${COLUMNS}`}>
            <span>{t("player")}</span>
            <span>{t("made")}</span>
            <span>{t("lost")}</span>
            <span>{t("status")}</span>
            <span>{t("check")}</span>
            <span>{t("notes")}</span>
          </div>
          <ol className="space-y-1.5 pt-2">
            {list.rows.map((row) => (
              <ScanRow
                key={row.id}
                row={row}
                open={open === row.id}
                toggle={() => setOpen(open === row.id ? null : row.id)}
                t={t}
                changed={changed}
              />
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

function Notice({ t, sent }: { t: Text; sent: () => void }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const send = () => {
    setState("sending");
    admin.notify().then(
      (answer) => {
        setState(answer.sent ? "sent" : "failed");
        sent();
      },
      () => setState("failed")
    );
  };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-row px-4 py-3 text-sm">
      <span className="text-muted">{t("notice.hint")}</span>
      <button
        type="button"
        className="btn-small px-4 py-2"
        disabled={state === "sending"}
        onClick={send}
      >
        {t("notice.send")}
      </button>
      {state === "sent" && <span className="text-up">{t("notice.sent")}</span>}
      {state === "failed" && <span className="text-down">{t("notice.failed")}</span>}
    </div>
  );
}

const PICTURE_CHANGES: Record<"remove" | "block" | "unblock", Partial<AdminAccount>> = {
  remove: { pictures: 0 },
  block: { pictures: 0, pictures_blocked: true },
  unblock: { pictures_blocked: false },
};

function AccountPictures({
  row,
  t,
  changed,
}: {
  row: AdminAccount;
  t: Text;
  changed: (change: Partial<AdminAccount>) => void;
}) {
  const [failed, setFailed] = useState(false);
  const run = (action: "remove" | "block" | "unblock") => async () => {
    try {
      await admin.pictures(row.osu_id, action);
      setFailed(false);
      changed(PICTURE_CHANGES[action]);
    } catch {
      setFailed(true);
    }
  };
  return (
    <span className="hidden flex-wrap items-center gap-1.5 md:flex">
      {row.pictures > 0 ? (
        <Link to={`/pictures/${row.osu_id}`} className="link tabular-nums">
          {row.pictures}
        </Link>
      ) : (
        <span className="tabular-nums text-meta">0</span>
      )}
      {row.pictures_blocked && (
        <span className="chip bg-down/15 text-down">{t("accounts.blocked")}</span>
      )}
      {row.pictures > 0 && (
        <ConfirmButton
          label={t("accounts.removePictures")}
          confirmText={t("confirm")}
          run={run("remove")}
        />
      )}
      {row.pictures_blocked ? (
        <ConfirmButton
          label={t("accounts.unblockPictures")}
          confirmText={t("confirm")}
          run={run("unblock")}
        />
      ) : (
        <ConfirmButton
          label={t("accounts.blockPictures")}
          confirmText={t("confirm")}
          run={run("block")}
        />
      )}
      {failed && <span className="text-xs text-down">{t("failed")}</span>}
    </span>
  );
}

function Accounts({ t }: { t: Text }) {
  const f = useFormat();
  const [list, setList] = useState<AdminAccounts | "error" | null>(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    admin.accounts(0, controller.signal).then(setList, () => {
      if (!controller.signal.aborted) {
        setList("error");
      }
    });
    return () => controller.abort();
  }, [version]);
  if (list === null) {
    return <Rows count={4} />;
  }
  if (list === "error") {
    return (
      <Message
        title={t("loadFailed")}
        action={
          <button
            type="button"
            className="btn-small"
            onClick={() => setVersion((current) => current + 1)}
          >
            {t("tryAgain")}
          </button>
        }
      />
    );
  }
  if (list.rows.length === 0) {
    return <Message title={t("accounts.empty")} />;
  }
  const more = () => {
    setLoading(true);
    admin.accounts(list.rows.length).then(
      (next) => {
        setList({ ...next, rows: [...list.rows, ...next.rows] });
        setLoading(false);
      },
      () => setLoading(false)
    );
  };
  return (
    <div className="pt-2">
      <div className={`hidden gap-3 px-4 pb-1 pt-4 text-xs text-meta md:grid ${ACCOUNT_COLUMNS}`}>
        <span>{t("player")}</span>
        <span>{t("accounts.firstLogin")}</span>
        <span>{t("accounts.lastLogin")}</span>
        <span>{t("accounts.scans")}</span>
        <span>{t("accounts.live")}</span>
        <span>{t("accounts.pictures")}</span>
      </div>
      <ol className="space-y-1.5 pt-2">
        {list.rows.map((row) => (
          <li key={row.osu_id} className="overflow-hidden rounded-lg bg-row">
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open === row.osu_id}
              onClick={() => setOpen((current) => (current === row.osu_id ? null : row.osu_id))}
              onKeyDown={onKeys(() =>
                setOpen((current) => (current === row.osu_id ? null : row.osu_id))
              )}
              className={`grid cursor-pointer items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-btn ${ACCOUNT_COLUMNS}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <ChevronDown
                  aria-hidden
                  size={14}
                  className={`shrink-0 text-meta transition-transform ${open === row.osu_id ? "rotate-180" : ""}`}
                />
                <Avatar id={row.osu_id} name={row.username} size={28} />
                <PlayerName
                  id={row.osu_id}
                  name={row.username}
                  page={row.published > 0 ? `/u/${row.osu_id}` : null}
                  t={t}
                />
              </span>
              <span title={f.moment(row.created_at * 1000)} className="hidden text-meta md:block">
                {f.ago(row.created_at * 1000)}
              </span>
              <span title={f.moment(row.seen_at * 1000)} className="text-meta">
                {f.ago(row.seen_at * 1000)}
              </span>
              <span className="hidden tabular-nums text-ink md:block">
                {row.scans}
                {row.published > 0 && (
                  <span className="text-meta">
                    {" "}
                    · {row.published} {t("accounts.public")}
                  </span>
                )}
              </span>
              <span className="hidden flex-wrap gap-1.5 md:flex">
                {row.app && <span className="chip bg-acc/15 text-acc">{t("accounts.app")}</span>}
                {row.web && <span className="chip bg-btn text-meta">{t("accounts.site")}</span>}
              </span>
              <span onClick={stop}>
                <AccountPictures
                  row={row}
                  t={t}
                  changed={(change) =>
                    setList((current) =>
                      current && current !== "error"
                        ? {
                            ...current,
                            rows: current.rows.map((item) =>
                              item.osu_id === row.osu_id ? { ...item, ...change } : item
                            ),
                          }
                        : current
                    )
                  }
                />
              </span>
            </div>
            {open === row.osu_id && <AccountDetail id={row.osu_id} t={t} />}
          </li>
        ))}
      </ol>
      {list.rows.length < list.total && (
        <div className="pt-3">
          <button type="button" className="btn-small" disabled={loading} onClick={more}>
            {t("accounts.more")}
          </button>
        </div>
      )}
    </div>
  );
}

function names(raw: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function took(from: number | null, to: number | null): string | null {
  if (from === null || to === null) {
    return null;
  }
  const seconds = Math.max(0, to - from);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

function AccountDetail({ id, t }: { id: number; t: Text }) {
  const f = useFormat();
  const [detail, setDetail] = useState<AdminAccountDetail | "error" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    admin.account(id, controller.signal).then(setDetail, () => {
      if (!controller.signal.aborted) {
        setDetail("error");
      }
    });
    return () => controller.abort();
  }, [id]);
  if (detail === null) {
    return <p className="px-4 pb-3 text-sm text-meta">…</p>;
  }
  if (detail === "error") {
    return <p className="px-4 pb-3 text-sm text-down">{t("loadFailed")}</p>;
  }
  const earlier = names(detail.account.previous_names);
  return (
    <div className="space-y-4 bg-row-hi px-4 pb-4 pt-3 text-sm">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-meta">
        <span>{t("account.firstSeen", { when: f.moment(detail.account.created_at * 1000) })}</span>
        <span>{t("account.lastSeen", { when: f.moment(detail.account.seen_at * 1000) })}</span>
        {earlier.length > 0 && <span>{t("previous", { names: earlier.join(", ") })}</span>}
        <span>
          {t("account.files", {
            pictures: detail.files.pictures,
            replays: detail.files.replay_files,
            size: f.size(detail.files.replay_bytes),
          })}
        </span>
        {detail.files.pictures_blocked && (
          <span className="text-down">{t("account.picturesBlocked")}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-meta">{t("account.sessions")}</span>
        {detail.sessions.length === 0 ? (
          <span className="text-meta">{t("account.none")}</span>
        ) : (
          detail.sessions.map((session) => (
            <span key={session.kind} className="chip bg-btn text-meta">
              {t(
                `account.kinds.${session.kind === "app" || session.kind === "web" || session.kind === "scan" ? session.kind : "other"}`
              )}{" "}
              · {t("account.until", { day: f.day(session.expires * 1000) })}
            </span>
          ))
        )}
      </div>
      <div>
        <h3 className="pb-1.5 text-xs uppercase tracking-wide text-meta">{t("account.scans")}</h3>
        {detail.scans.length === 0 ? (
          <p className="text-meta">{t("account.none")}</p>
        ) : (
          <ol className="space-y-1">
            {detail.scans.map((scan) => (
              <li
                key={scan.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-row px-3 py-1.5"
              >
                <span title={f.moment(scan.created_at * 1000)} className="w-24 text-meta">
                  {f.day(scan.created_at * 1000)}
                </span>
                <span className="chip bg-btn text-meta">
                  {scan.visibility === "public" ? t("account.public") : t("account.private")}
                </span>
                <StatusChip status={scan.status} />
                <span className="tabular-nums text-ink">
                  {scan.current_pp !== null ? f.pp(scan.current_pp) : "—"}
                </span>
                <span className="tabular-nums text-down">
                  {scan.lost_pp !== null ? f.lostPp(scan.lost_pp) : "—"}
                </span>
                <span className="text-meta">
                  {t("appFormula", { app: scan.app, formula: scan.formula })}
                </span>
                {scan.replays > 0 && (
                  <span className="text-meta">{t("account.replays", { count: scan.replays })}</span>
                )}
                {shown(scan.visibility, scan.status) && (
                  <Link
                    to={`/u/${id}?scan=${scan.id}`}
                    className="link ml-auto inline-flex items-center gap-1"
                  >
                    {t("open")}
                    <ExternalLink aria-hidden size={13} />
                  </Link>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
      {detail.site_scans.length > 0 && (
        <div>
          <h3 className="pb-1.5 text-xs uppercase tracking-wide text-meta">{t("tabs.site")}</h3>
          <ol className="space-y-1">
            {detail.site_scans.map((scan) => (
              <li
                key={scan.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-row px-3 py-1.5"
              >
                <span title={f.moment(scan.created_at * 1000)} className="w-24 text-meta">
                  {f.day(scan.created_at * 1000)}
                </span>
                <SiteState state={scan.state} t={t} />
                {scan.stage && scan.state === "running" && <span className="text-meta">{scan.stage}</span>}
                {took(scan.started_at, scan.finished_at) && (
                  <span className="text-meta">{took(scan.started_at, scan.finished_at)}</span>
                )}
                {scan.error && <span className="text-down">{scan.error}</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function SiteState({ state, t }: { state: string; t: Text }) {
  const tone =
    state === "done"
      ? "bg-up/15 text-up"
      : state === "failed"
        ? "bg-down/15 text-down"
        : "bg-acc/15 text-acc";
  return (
    <span className={`chip ${tone}`}>
      {state === "done" || state === "failed" || state === "queued" || state === "running"
        ? t(`site.states.${state}`)
        : state}
    </span>
  );
}

function SiteScans({ t }: { t: Text }) {
  const f = useFormat();
  const [list, setList] = useState<AdminSiteScans | "error" | null>(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    admin.siteScans(0, controller.signal).then(setList, () => {
      if (!controller.signal.aborted) {
        setList("error");
      }
    });
    return () => controller.abort();
  }, [version]);
  if (list === null) {
    return <Rows count={4} />;
  }
  if (list === "error") {
    return (
      <Message
        title={t("loadFailed")}
        action={
          <button
            type="button"
            className="btn-small"
            onClick={() => setVersion((current) => current + 1)}
          >
            {t("tryAgain")}
          </button>
        }
      />
    );
  }
  if (list.rows.length === 0) {
    return <Message title={t("site.empty")} />;
  }
  const more = () => {
    setLoading(true);
    admin.siteScans(list.rows.length).then(
      (next) => {
        setList({ ...next, rows: [...list.rows, ...next.rows] });
        setLoading(false);
      },
      () => setLoading(false)
    );
  };
  return (
    <div className="pt-4">
      <ol className="space-y-1.5">
        {list.rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg bg-row px-4 py-2.5 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Avatar id={row.osu_id} name={row.username ?? String(row.osu_id)} size={28} />
              <PlayerName
                id={row.osu_id}
                name={row.username ?? String(row.osu_id)}
                page={row.submission_id ? `/u/${row.osu_id}?scan=${row.submission_id}` : null}
                t={t}
              />
            </span>
            <span title={f.moment(row.created_at * 1000)} className="text-meta">
              {f.ago(row.created_at * 1000)}
            </span>
            <SiteState state={row.state} t={t} />
            {row.stage && row.state === "running" && (
              <span className="text-meta">
                {row.stage}
                {row.total ? ` ${row.done ?? 0}/${row.total}` : ""}
              </span>
            )}
            <span className="text-meta">{t("site.upload", { size: f.size(row.size) })}</span>
            {took(row.started_at, row.finished_at) && (
              <span className="text-meta">
                {t("site.took", { time: took(row.started_at, row.finished_at) ?? "" })}
              </span>
            )}
            {row.usd !== null && <span className="text-meta">≈ ${row.usd.toFixed(4)}</span>}
            {row.error && <span className="w-full text-down">{row.error}</span>}
          </li>
        ))}
      </ol>
      {list.rows.length < list.total && (
        <div className="pt-3">
          <button type="button" className="btn-small" disabled={loading} onClick={more}>
            {t("accounts.more")}
          </button>
        </div>
      )}
    </div>
  );
}

function RestoreQueue({ t }: { t: Text }) {
  const [data, setData] = useState<AdminRestore | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    const refresh = async () => {
      if (document.hidden || loading) return;
      loading = true;
      const request = new AbortController();
      const timeout = window.setTimeout(() => request.abort(), 12000);
      const cancel = () => request.abort();
      controller.signal.addEventListener("abort", cancel, { once: true });
      try {
        const sample = await admin.restore(request.signal);
        if (!controller.signal.aborted) {
          setData(sample);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener("abort", cancel);
        loading = false;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [version]);

  if (failed) {
    return (
      <Message
        title={t("loadFailed")}
        action={<button type="button" className="btn-small" onClick={() => setVersion((v) => v + 1)}>{t("tryAgain")}</button>}
      />
    );
  }
  if (!data) return <Rows count={3} />;

  const counters = [
    [t("restore.active"), data.active, t("restore.waiting", { n: data.waiting })],
    [t("restore.minute"), data.minute.ok, t("restore.retries", { n: data.minute.waits })],
    [t("restore.api"), data.calls + " / " + data.rate, t("restore.share", { n: data.per_minute })],
    [t("restore.completed"), data.today.finished, t("restore.lists", { n: data.today.lists })],
  ];
  return (
    <section className="pt-4 text-sm tabular-nums" aria-label={t("tabs.restore")}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counters.map(([label, value, detail]) => (
          <div className="rounded-lg bg-row px-4 py-3" key={label}>
            <p className="font-medium text-lbl">{label}</p>
            <p className="py-1 text-xl font-semibold text-ink">{value}</p>
            <p className="text-meta">{detail}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap justify-between gap-2 py-4 text-meta">
        <p>{t("restore.mapsQueued", { n: data.maps_queued })}</p>
        <p>{t("restore.after", { n: data.today.submitted })}</p>
        <p>{t("restore.refresh")}</p>
      </div>
      {data.upstream_wait_s > 0 && (
        <p className="pb-3 text-down">{t("restore.upstream", { n: data.upstream_wait_s })}</p>
      )}
      {data.searches.length === 0 ? <Message title={t("restore.empty")} /> : (
        <ol className="space-y-1.5">
          {data.searches.map((row) => (
            <li key={row.number} className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg bg-row px-4 py-3 sm:grid-cols-4">
              <span className="font-medium text-ink">#{row.number} · {t(row.phase === "maps" ? "restore.maps" : "restore.scores")}</span>
              <span className="text-lbl">{row.phase === "maps" ? t("restore.entries", { n: row.maps }) : t("restore.checked", { n: row.scores })}</span>
              <span className={row.waiting ? "text-meta" : "text-up"}>{t(row.waiting ? "restore.inQueue" : "restore.running")}</span>
              <span className="text-meta sm:text-right">{row.last_ok_s === null ? t("restore.first") : t("restore.last", { n: row.last_ok_s })}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="max-w-prose pt-4 text-meta">{t("restore.note")}</p>
    </section>
  );
}

function Overview({ t }: { t: Text }) {
  const f = useFormat();
  const [data, setData] = useState<AdminOverview | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    admin.overview(controller.signal).then(setData, () => setData(null));
    return () => controller.abort();
  }, []);
  if (!data) {
    return null;
  }
  const groups: { title: string; lines: string[] }[] = [
    {
      title: t("overview.accounts"),
      lines: [
        t("overview.accountsTotal", { count: data.accounts.total }),
        t("overview.newDay", { count: data.accounts.new_day }),
        t("overview.seenDay", { count: data.accounts.seen_day }),
      ],
    },
    {
      title: t("overview.scans"),
      lines: [
        t("overview.scansTotal", { count: data.scans.total }),
        t("overview.scansDay", { count: data.scans.day }),
        t("overview.public", { count: data.scans.public }),
      ],
    },
    {
      title: t("tabs.site"),
      lines: [
        t("overview.siteDay", {
          count: data.site.day,
          daily: data.site.daily,
          each: data.site.per_account,
        }),
        t("overview.queue", {
          queued: data.site.queued,
          running: data.site.running,
          failed: data.site.failed_day,
        }),
        t("overview.month", {
          scans: data.site.month_scans,
          usd: data.site.month_usd.toFixed(2),
          budget: data.site.budget,
        }),
      ],
    },
    {
      title: t("overview.storage"),
      lines: [
        t("overview.storageSize", { size: f.size(data.storage.bytes) }),
        t("overview.storageCost", {
          usd: data.storage.usd.toFixed(2),
          budget: data.storage.budget,
        }),
        t("overview.files", { pictures: data.storage.pictures, replays: data.storage.replays }),
      ],
    },
  ];
  return (
    <div className="grid gap-3 pb-4 sm:grid-cols-2 lg:grid-cols-4">
      {groups.map((group) => (
        <div key={group.title} className="rounded-lg bg-row px-4 py-3 text-sm">
          <p className="pb-1 font-medium text-lbl">{group.title}</p>
          {group.lines.map((line) => (
            <p key={line} className="text-meta">
              {line}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}

function Log({ t }: { t: Text }) {
  const f = useFormat();
  const [entries, setEntries] = useState<AdminLogEntry[] | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    admin.log(controller.signal).then(setEntries, () => setEntries([]));
    return () => controller.abort();
  }, [version]);
  const notice = <Notice t={t} sent={() => setVersion((current) => current + 1)} />;
  if (entries === null) {
    return <Rows count={3} />;
  }
  if (entries.length === 0) {
    return (
      <>
        {notice}
        <Message title={t("logEmpty")} />
      </>
    );
  }
  return (
    <>
      {notice}
      <ol className="space-y-1.5 pt-4">
        {entries.map((entry, index) => (
          <li
            key={`${entry.at}-${index}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-row px-4 py-2.5 text-sm"
          >
            <span className="text-meta">{f.ago(entry.at * 1000)}</span>
            <span className="font-medium text-lbl">{entry.action === "scan_report" ? t("scanReport") : entry.action}</span>
            {entry.detail && <span className="text-ink">{entry.detail}</span>}
            {entry.submission_id && (
              <span className="font-mono text-xs text-meta">{entry.submission_id}</span>
            )}
            <span className="ml-auto text-meta">{entry.username ?? entry.osu_id}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function Admin() {
  const t = useSection("admin");
  useTitle(t("title"));
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>(() => window.location.hash === "#restore" ? "restore" : "accounts");
  useEffect(() => {
    const controller = new AbortController();
    admin.me(controller.signal).then(
      () => setAllowed(true),
      () => {
        if (!controller.signal.aborted) {
          setAllowed(false);
        }
      }
    );
    return () => controller.abort();
  }, []);
  if (allowed === false) {
    return <NotFound />;
  }
  if (allowed === null) {
    return null;
  }
  return (
    <PageShell>
      <Cover>
        <CoverTitle title={t("title")} subtitle={t("subtitle")} />
      </Cover>
      <Sheet>
        <Overview t={t} />
        <Tabs
          label={t("title")}
          tabs={[
            { id: "accounts", label: t("tabs.accounts") },
            { id: "scans", label: t("tabs.scans") },
            { id: "restore", label: t("tabs.restore") },
            { id: "site", label: t("tabs.site") },
            { id: "log", label: t("tabs.log") },
          ]}
          active={tab}
          onChange={(next: Tab) => {
            setTab(next);
            const url = new URL(window.location.href);
            url.hash = next === "restore" ? "restore" : "";
            window.history.replaceState(window.history.state, "", url);
          }}
        />
        {tab === "accounts" && <Accounts t={t} />}
        {tab === "scans" && <Scans t={t} />}
        {tab === "site" && <SiteScans t={t} />}
        {tab === "restore" && <RestoreQueue t={t} />}
        {tab === "log" && <Log t={t} />}
      </Sheet>
    </PageShell>
  );
}
