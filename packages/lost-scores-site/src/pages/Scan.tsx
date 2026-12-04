import { Check, Copy, FolderOpen, LogIn } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import Consent from "@/components/Consent";
import { Cover, CoverTitle, PageShell, Section, Sheet } from "@/components/Layout";
import { LOGIN_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { rememberPage } from "@/lib/back";
import {
  bundleOf,
  gzipped,
  readReplays,
  scanOf,
  scanState,
  sendReplay,
  upload,
  type BrowserScan,
  type Reading,
  type ScanState,
  type WaitingReplay,
} from "@/lib/browserScan";
import { useFormat } from "@/lib/format";
import { useSection, type Words } from "@/lib/i18n";
import { useTitle } from "@/lib/title";

type Text = Words<"scan">;

const FOLDER = "%localappdata%\\osu!\\Data\\r";
const POLL_MS = 2000;

type Phase =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "reading"; done: number; total: number }
  | { kind: "empty"; reading: Reading }
  | { kind: "sending"; sent: number; total: number }
  | { kind: "scanning"; scan: BrowserScan }
  | { kind: "replays"; scan: BrowserScan; done: number; total: number }
  | { kind: "finished"; scan: BrowserScan; failed: number; missing: number }
  | { kind: "failed"; message: string };

function waitingOf(scan: BrowserScan): WaitingReplay[] {
  return scan.replays.filter((replay) => !scan.sent.includes(replay.row));
}

function Bar({ value }: { value: number | null }) {
  return (
    <div className="mt-3 h-2 overflow-hidden rounded-full bg-btn">
      <div
        className={`h-full rounded-full bg-acc transition-[width] duration-500 ${value === null ? "w-1/3 animate-pulse" : ""}`}
        style={value === null ? undefined : { width: `${Math.max(2, Math.min(100, value * 100))}%` }}
      />
    </div>
  );
}

function CopyPath({ t }: { t: Text }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-field py-px pl-2 pr-0.5 align-baseline">
      <code className="text-lbl">{FOLDER}</code>
      <button
        type="button"
        aria-label={t("copy")}
        title={t("copy")}
        onClick={() =>
          navigator.clipboard.writeText(FOLDER).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            },
            () => setCopied(false),
          )
        }
        className="grid h-6 w-6 place-items-center rounded text-muted transition-colors hover:bg-btn hover:text-lbl"
      >
        {copied ? <Check aria-hidden size={15} className="text-acc" /> : <Copy aria-hidden size={15} />}
      </button>
    </span>
  );
}

const STAGES = ["starting", "replays", "maps", "scan", "pictures"] as const;
const ERRORS = ["scan_running", "busy", "too_big", "terms_required", "login_required"] as const;
const WAITS = ["hourly_limit", "daily_limit", "daily_busy", "budget"] as const;

function stageOf(scan: BrowserScan): (typeof STAGES)[number] {
  return STAGES.find((stage) => stage === scan.stage) ?? "starting";
}

function stageLine(scan: BrowserScan, t: Text): string {
  if (scan.state === "queued") {
    return t("stages.queued", { place: scan.place ?? 1 });
  }
  if (scan.stage === "maps" && scan.total) {
    return t("stages.maps", { done: scan.done ?? 0, total: scan.total });
  }
  return t(`stages.${stageOf(scan)}`);
}

function stageValue(scan: BrowserScan): number | null {
  if (scan.state === "queued") {
    return null;
  }
  const at = STAGES.indexOf(stageOf(scan));
  const inside = scan.stage === "maps" && scan.total ? (scan.done ?? 0) / scan.total : 0.5;
  return (at + inside) / STAGES.length;
}

function errorText(code: unknown, t: Text, later: (seconds: number) => string): string {
  if (typeof code === "object" && code !== null) {
    const { error, retry_after } = code as { error?: string; retry_after?: number };
    const waiting = WAITS.find((item) => item === error);
    if (waiting) {
      return t(`errors.${waiting}`, { wait: later(retry_after ?? 3600) });
    }
    const known = ERRORS.find((item) => item === error);
    if (known) {
      return t(`errors.${known}`);
    }
  }
  return t("errors.other");
}

export default function Scan() {
  const t = useSection("scan");
  useTitle(t("title"));
  const f = useFormat();
  const { me, ready } = useAuth();
  const [state, setState] = useState<ScanState | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [agreed, setAgreed] = useState(false);
  const files = useRef(new Map<string, File>());
  const picker = useRef<HTMLInputElement>(null);
  const sendingReplays = useRef(false);
  const later = useCallback(
    (seconds: number) =>
      seconds < 90 * 60
        ? t("minutes", { count: Math.max(1, Math.ceil(seconds / 60)) })
        : seconds < 48 * 3600
          ? t("hours", { count: Math.ceil(seconds / 3600) })
          : t("days", { count: Math.ceil(seconds / 86_400) }),
    [t],
  );

  const sendReplays = useCallback(
    async (scan: BrowserScan) => {
      if (!scan.submission_id || sendingReplays.current) {
        return;
      }
      const submission = scan.submission_id;
      const left = waitingOf(scan);
      const missing = left.filter((replay) => !files.current.has(replay.file));
      const ready: WaitingReplay[] = left.filter((replay) => files.current.has(replay.file));
      if (ready.length === 0) {
        setPhase({ kind: "finished", scan, failed: 0, missing: missing.length });
        return;
      }
      sendingReplays.current = true;
      let failed = 0;
      const sent = [...scan.sent];
      setPhase({ kind: "replays", scan, done: 0, total: ready.length });
      for (const [index, replay] of ready.entries()) {
        const file = files.current.get(replay.file);
        let answer = file ? await sendReplay(submission, replay.row, file).catch(() => null) : null;
        if (answer && !answer.ok && answer.retryAfter && answer.retryAfter <= 30) {
          await new Promise((resolve) => setTimeout(resolve, answer!.retryAfter! * 1000));
          answer = file ? await sendReplay(submission, replay.row, file).catch(() => null) : null;
        }
        if (answer?.ok) {
          sent.push(replay.row);
        } else {
          failed += 1;
        }
        setPhase({ kind: "replays", scan, done: index + 1, total: ready.length });
      }
      sendingReplays.current = false;
      setPhase({ kind: "finished", scan: { ...scan, sent }, failed, missing: missing.length });
    },
    [],
  );

  const follow = useCallback(
    (scan: BrowserScan) => {
      if (scan.state === "done") {
        void sendReplays(scan);
      } else if (scan.state === "failed") {
        setPhase({ kind: "failed", message: scan.error ?? t("errors.other") });
      } else {
        setPhase({ kind: "scanning", scan });
      }
    },
    [sendReplays, t],
  );

  useEffect(() => {
    if (!ready) {
      return;
    }
    if (!me) {
      setPhase({ kind: "ready" });
      return;
    }
    const controller = new AbortController();
    scanState(controller.signal).then(
      (answer) => {
        setState(answer);
        setAgreed(answer?.agreed ?? false);
        const scan = answer?.scan;
        if (scan && (scan.state === "queued" || scan.state === "running")) {
          setPhase({ kind: "scanning", scan });
        } else if (scan?.state === "done" && scan.submission_id && Date.now() / 1000 - scan.created_at < 6 * 3600 && waitingOf(scan).length > 0) {
          setPhase({ kind: "finished", scan, failed: 0, missing: waitingOf(scan).length });
        } else {
          setPhase({ kind: "ready" });
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setPhase({ kind: "failed", message: t("errors.other") });
        }
      },
    );
    return () => controller.abort();
  }, [me, ready, t]);

  const scanId = phase.kind === "scanning" ? phase.scan.id : null;
  useEffect(() => {
    if (!scanId) {
      return;
    }
    const controller = new AbortController();
    const timer = setInterval(() => {
      scanOf(scanId, controller.signal).then(
        (scan) => {
          if (scan.state === "done" || scan.state === "failed") {
            clearInterval(timer);
          }
          follow(scan);
        },
        () => undefined,
      );
    }, POLL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [scanId, follow]);

  useEffect(() => {
    const busy = phase.kind === "reading" || phase.kind === "sending" || phase.kind === "scanning" || phase.kind === "replays";
    if (!busy) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase.kind]);

  const chosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const list = [...(event.target.files ?? [])];
    event.target.value = "";
    if (list.length === 0 || !state) {
      return;
    }
    files.current = new Map(list.map((file) => [file.name, file]));
    if (phase.kind === "finished") {
      void sendReplays(phase.scan);
      return;
    }
    setPhase({ kind: "reading", done: 0, total: list.length });
    const reading = await readReplays(list, state.names, (done, total) => setPhase({ kind: "reading", done, total }));
    if (reading.picked.length === 0) {
      setPhase({ kind: "empty", reading });
      return;
    }
    const packed = await gzipped(bundleOf(reading.picked));
    if (packed.size > state.max_bytes) {
      setPhase({ kind: "failed", message: t("errors.too_big") });
      return;
    }
    setPhase({ kind: "sending", sent: 0, total: packed.size });
    try {
      const answer = await upload(packed, (sent, total) => setPhase({ kind: "sending", sent, total }));
      if (answer.status === 202) {
        follow(answer.body as BrowserScan);
      } else if (answer.status === 409 && (answer.body as { scan?: BrowserScan } | null)?.scan) {
        follow((answer.body as { scan: BrowserScan }).scan);
      } else {
        setPhase({ kind: "failed", message: errorText(answer.body, t, later) });
      }
    } catch {
      setPhase({ kind: "failed", message: t("errors.network") });
    }
  };

  const choose = () => picker.current?.click();
  const blocked =
    state?.limit != null
      ? t(`errors.${state.limit}`, { wait: later(state.retry_after ?? 3600) })
      : (state?.wait ?? 0) > 0
        ? t("errors.hourly_limit", { wait: later(state!.wait) })
        : null;

  return (
    <PageShell>
      <Cover>
        <CoverTitle title={t("title")} subtitle={t("subtitle")} />
      </Cover>
      <Sheet>
        <div className="space-y-6 pt-4">
          <div className="rounded-2xl bg-row p-5" aria-live="polite">
            <input ref={picker} type="file" className="hidden" onChange={chosen} {...{ webkitdirectory: "", directory: "" }} multiple />
            {!ready ? (
              <p className="text-muted">{t("checking")}</p>
            ) : !me ? (
              <div className="space-y-3">
                <p className="text-muted">{t("logInFirst")}</p>
                <a href={LOGIN_URL} onClick={rememberPage} className="btn-primary text-base">
                  <LogIn aria-hidden size={18} />
                  {t("logIn")}
                </a>
                <Consent />
              </div>
            ) : (
              <Panel
                phase={phase}
                t={t}
                f={f}
                agreed={agreed}
                setAgreed={setAgreed}
                blocked={blocked}
                choose={choose}
                me={me}
              />
            )}
          </div>

          <Section title={t("differsTitle")}>
            <ul className="space-y-2.5">
              {t.raw<string[]>("differs").map((line) => (
                <li key={line} className="flex gap-3 text-muted">
                  <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-acc" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-muted">
              {t.rich("program", {
                link: (text) => (
                  <Link to="/download" className="link">
                    {text}
                  </Link>
                ),
              })}
            </p>
          </Section>

          <Section title={t("stepsTitle")}>
            <ol className="space-y-2.5">
              {[t("steps.login"), t.rich("steps.folder", { path: () => <CopyPath t={t} /> }), t("steps.wait")].map((line, index) => (
                <li key={index} className="flex gap-3 text-muted">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-btn text-sm font-semibold text-acc">{index + 1}</span>
                  <span className="pt-px">{line}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-meta">{t("wine")}</p>
          </Section>

          <Section title={t("sentTitle")}>
            <p className="text-muted">{t("sent")}</p>
          </Section>
        </div>
      </Sheet>
    </PageShell>
  );
}

interface PanelProps {
  phase: Phase;
  t: Text;
  f: ReturnType<typeof useFormat>;
  agreed: boolean;
  setAgreed: (value: boolean) => void;
  blocked: string | null;
  choose: () => void;
  me: { id: number; username: string };
}

function Panel({ phase, t, f, agreed, setAgreed, blocked, choose, me }: PanelProps) {
  const chooseButton = (label: string, disabled = false) => (
    <button type="button" onClick={choose} disabled={disabled} className="btn-primary text-base disabled:cursor-not-allowed disabled:opacity-50">
      <FolderOpen aria-hidden size={18} />
      {label}
    </button>
  );
  switch (phase.kind) {
    case "loading":
      return <p className="text-muted">{t("checking")}</p>;
    case "reading":
      return (
        <div>
          <p className="text-lbl">{t("reading", { done: f.whole(phase.done), total: f.whole(phase.total) })}</p>
          <Bar value={phase.total ? phase.done / phase.total : null} />
        </div>
      );
    case "sending":
      return (
        <div>
          <p className="text-lbl">{t("sending", { sent: f.size(phase.sent), total: f.size(phase.total) })}</p>
          <Bar value={phase.total ? phase.sent / phase.total : null} />
        </div>
      );
    case "scanning":
      return (
        <div>
          <p className="text-lbl">{stageLine(phase.scan, t)}</p>
          <Bar value={stageValue(phase.scan)} />
          <p className="mt-2 text-sm text-meta">{t("keepOpen")}</p>
        </div>
      );
    case "replays":
      return (
        <div>
          <p className="text-lbl">{t("replays", { done: phase.done, total: phase.total })}</p>
          <Bar value={phase.total ? phase.done / phase.total : null} />
          <p className="mt-2 text-sm text-meta">{t("keepOpenReplays")}</p>
        </div>
      );
    case "finished":
      return (
        <div className="space-y-3">
          <p className="text-lbl">{t("done")}</p>
          {phase.scan.warning && <p className="text-sm text-meta">{t("picturesLater")}</p>}
          {phase.failed > 0 && <p className="text-sm text-muted">{t("replaysFailed", { count: phase.failed })}</p>}
          {phase.missing > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-muted">{t("replaysMissing", { count: phase.missing })}</p>
              {chooseButton(t("chooseAgain"))}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Link to={`/u/${me.id}`} className="btn-primary text-base">
              {t("open")}
            </Link>
            <Link to={`/pictures/${me.id}`} className="btn-secondary text-base">
              {t("pictures")}
            </Link>
          </div>
        </div>
      );
    case "empty":
      return (
        <div className="space-y-3">
          <p className="text-lbl">{t("noneOfYours", { name: me.username })}</p>
          <p className="text-sm text-muted">{t("emptyDetails", { replays: phase.reading.replays, others: phase.reading.others })}</p>
          {chooseButton(t("chooseOther"))}
        </div>
      );
    case "failed":
      return (
        <div className="space-y-3">
          <p className="text-lbl">{t("failed")}</p>
          <p className="text-sm text-muted">{phase.message}</p>
          {chooseButton(t("tryAgain"), !agreed || blocked !== null)}
        </div>
      );
    case "ready":
      return (
        <div className="space-y-4">
          <label className="flex cursor-pointer items-start gap-3 text-muted">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-acc" />
            <span>
              {t.rich("agree", {
                terms: (text) => (
                  <Link to="/terms" className="link">
                    {text}
                  </Link>
                ),
                privacy: (text) => (
                  <Link to="/privacy" className="link">
                    {text}
                  </Link>
                ),
              })}
            </span>
          </label>
          {blocked && <p className="text-sm text-muted">{blocked}</p>}
          {chooseButton(t("choose"), !agreed || blocked !== null)}
        </div>
      );
  }
}
