import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  FileSearch,
  FolderOpen,
  Image as ImageIcon,
  LogIn,
  Map as MapIcon,
  Minus,
  Monitor,
  Radar,
  Send,
  Upload,
  type LucideIcon,
} from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import Consent from "@/components/Consent";
import { Cover, CoverTitle, PageShell, Section, Sheet } from "@/components/Layout";
import { api, ApiError, LOGIN_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { rememberPage } from "@/lib/back";
import {
  bundleOf,
  droppedEntries,
  filesOfEntries,
  gzipped,
  inReplayFolder,
  joinedReadings,
  lazerHash,
  readReplays,
  scanOf,
  scanState,
  sendReplay,
  upload,
  uploadName,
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
const CLIENT_KEY = "scanClient";

type Client = "stable" | "lazer" | "both";

function savedClient(): Client | null {
  try {
    const value = localStorage.getItem(CLIENT_KEY);
    return value === "stable" || value === "lazer" || value === "both" ? value : null;
  } catch {
    return null;
  }
}

function ClientLogo({ kind, size }: { kind: "stable" | "lazer"; size: number }) {
  return <img src={`/brand/osu-${kind}.svg`} alt="" width={size} height={size} className="shrink-0" />;
}

function ClientChoice({ client, pick, t }: { client: Client | null; pick: (value: Client) => void; t: Text }) {
  const options: { id: Client; logos: ("stable" | "lazer")[] }[] = [
    { id: "stable", logos: ["stable"] },
    { id: "lazer", logos: ["lazer"] },
    { id: "both", logos: ["stable", "lazer"] },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-lbl">{t("clientTitle")}</legend>
      <div className="grid grid-cols-3 gap-2 pt-1">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={client === option.id}
            onClick={() => pick(option.id)}
            className={`flex flex-col items-center gap-2 rounded-xl border-2 px-2 py-3 transition-colors ${
              client === option.id ? "border-acc bg-row-hi" : "border-transparent bg-btn hover:bg-row-hover"
            }`}
          >
            <span className="flex h-10 items-center gap-1.5">
              {option.logos.map((logo) => (
                <ClientLogo key={logo} kind={logo} size={option.logos.length > 1 ? 32 : 40} />
              ))}
            </span>
            <span className="text-sm font-semibold text-lbl">{t(`client.${option.id}`)}</span>
            <span className="text-center text-xs text-meta">{t(`clientHint.${option.id}`)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
const POLL_MS = 2000;

type Phase =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "reading"; done: number; total: number }
  | { kind: "empty"; reading: Reading }
  | { kind: "second"; first: Reading; lazer: boolean }
  | { kind: "sending"; sent: number; total: number }
  | { kind: "scanning"; scan: BrowserScan }
  | { kind: "replays"; scan: BrowserScan; done: number; total: number }
  | { kind: "finished"; scan: BrowserScan; failed: number; missing: number }
  | { kind: "failed"; message: string; report?: BrowserScan };

function waitingOf(scan: BrowserScan): WaitingReplay[] {
  return scan.replays.filter((replay) => !scan.sent.includes(replay.row));
}

const TRACK: [Track, LucideIcon][] = [
  ["read", FileSearch],
  ["send", Upload],
  ["maps", MapIcon],
  ["scan", Radar],
  ["pictures", ImageIcon],
  ["replays", Send],
];

type Track = "read" | "send" | "maps" | "scan" | "pictures" | "replays";

function trackOf(phase: Phase): Track | null {
  switch (phase.kind) {
    case "reading":
      return "read";
    case "sending":
      return "send";
    case "scanning":
      return phase.scan.state === "queued" ||
        phase.scan.stage === "starting" ||
        phase.scan.stage === "replays"
        ? "send"
        : phase.scan.stage === "maps"
          ? "maps"
          : phase.scan.stage === "pictures"
            ? "pictures"
            : "scan";
    case "replays":
      return "replays";
    default:
      return null;
  }
}

function Stepper({ at, t }: { at: Track; t: Text }) {
  const current = TRACK.findIndex(([step]) => step === at);
  return (
    <ol className="flex items-start justify-between gap-1">
      {TRACK.map(([step, Icon], index) => {
        const done = index < current;
        const now = index === current;
        return (
          <li key={step} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {index > 0 && (
              <span
                aria-hidden
                className={`absolute right-1/2 top-[18px] z-0 h-0.5 w-full -translate-y-1/2 ${done || now ? "bg-acc/60" : "bg-divider"}`}
              />
            )}
            <span
              className={`relative z-10 grid h-9 w-9 place-items-center rounded-full transition-colors ${
                now
                  ? "bg-acc text-white ring-4 ring-acc/25"
                  : done
                    ? "bg-row text-acc ring-2 ring-acc/60"
                    : "bg-btn text-faint"
              }`}
            >
              {done ? (
                <Check aria-hidden size={17} />
              ) : (
                <Icon aria-hidden size={17} className={now ? "animate-pulse" : ""} />
              )}
            </span>
            <span className={`text-xs ${now ? "font-medium text-lbl" : "text-meta"}`}>
              {t(`track.${step}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Bar({ value }: { value: number | null }) {
  return (
    <div className="mt-3 h-2 overflow-hidden rounded-full bg-btn">
      <div
        className={`h-full rounded-full bg-acc transition-[width] duration-500 ${value === null ? "w-1/3 animate-pulse" : ""}`}
        style={
          value === null ? undefined : { width: `${Math.max(2, Math.min(100, value * 100))}%` }
        }
      />
    </div>
  );
}

function CopyPath({ t }: { t: Text }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-field py-px pl-2 pr-0.5 align-baseline">
      <code className="text-lbl">
        {FOLDER.split("\\").map((part, index, parts) => (
          <Fragment key={index}>
            {part}
            {index < parts.length - 1 && (
              <>
                {"\\"}
                <wbr />
              </>
            )}
          </Fragment>
        ))}
      </code>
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
            () => setCopied(false)
          )
        }
        className="grid h-6 w-6 place-items-center rounded text-muted transition-colors hover:bg-btn hover:text-lbl"
      >
        {copied ? (
          <Check aria-hidden size={15} className="text-acc" />
        ) : (
          <Copy aria-hidden size={15} />
        )}
      </button>
    </span>
  );
}

const STAGES = ["starting", "replays", "maps", "scan", "pictures"] as const;
const ERRORS = ["scan_running", "busy", "too_big", "terms_required", "login_required"] as const;
const WAITS = ["hourly_limit", "daily_limit", "daily_busy", "budget", "library"] as const;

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
    [t]
  );

  const sendReplays = useCallback(async (scan: BrowserScan) => {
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
  }, []);

  const follow = useCallback(
    (scan: BrowserScan) => {
      if (scan.state === "done") {
        void sendReplays(scan);
      } else if (scan.state === "failed") {
        setPhase({ kind: "failed", message: scan.error ?? t("errors.other"), report: scan });
      } else {
        setPhase({ kind: "scanning", scan });
      }
    },
    [sendReplays, t]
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
        } else if (
          scan?.state === "done" &&
          scan.submission_id &&
          Date.now() / 1000 - scan.created_at < 6 * 3600 &&
          waitingOf(scan).length > 0
        ) {
          setPhase({ kind: "finished", scan, failed: 0, missing: waitingOf(scan).length });
        } else {
          setPhase({ kind: "ready" });
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setPhase({ kind: "failed", message: t("errors.other") });
        }
      }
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
        () => undefined
      );
    }, POLL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [scanId, follow]);

  useEffect(() => {
    const busy = phase.kind === "reading" || phase.kind === "sending" || phase.kind === "replays";
    if (!busy) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase.kind]);

  const [picking, setPicking] = useState(false);
  useEffect(() => {
    const input = picker.current;
    const stop = () => setPicking(false);
    input?.addEventListener("cancel", stop);
    return () => input?.removeEventListener("cancel", stop);
  }, []);

  const chosen = async (event: ChangeEvent<HTMLInputElement>) => {
    setPicking(false);
    const list = [...(event.target.files ?? [])];
    event.target.value = "";
    await take(list);
  };

  const [client, setClient] = useState<Client | null>(savedClient);
  const both = client === "both";
  const pickClient = (value: Client) => {
    setClient(value);
    try {
      localStorage.setItem(CLIENT_KEY, value);
    } catch {
      return;
    }
  };
  const pending = useRef<{ reading: Reading; files: Map<string, File> } | null>(null);

  const take = async (list: File[]) => {
    if (list.length === 0 || !state) {
      return;
    }
    const named = new Map(list.map((file) => [uploadName(file), file]));
    if (phase.kind === "finished") {
      files.current = named;
      void sendReplays(phase.scan);
      return;
    }
    setPhase({ kind: "reading", done: 0, total: list.length });
    const read = await readReplays(list, state.names, (done, total) =>
      setPhase({ kind: "reading", done, total })
    );
    const earlier = pending.current;
    pending.current = null;
    const reading = earlier ? joinedReadings(earlier.reading, read) : read;
    files.current = earlier ? new Map([...earlier.files, ...named]) : named;
    const lazer = list.some((file) => lazerHash(file) !== null);
    const stable = list.some((file) => lazerHash(file) === null && inReplayFolder(file));
    if (both && !earlier && !(lazer && stable)) {
      pending.current = { reading, files: files.current };
      setPhase({ kind: "second", first: reading, lazer });
      return;
    }
    await send(reading);
  };

  const skipSecond = () => {
    const earlier = pending.current;
    pending.current = null;
    if (earlier) {
      files.current = earlier.files;
      void send(earlier.reading);
    }
  };

  const send = async (reading: Reading) => {
    if (!state) {
      return;
    }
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
      const answer = await upload(packed, (sent, total) =>
        setPhase({ kind: "sending", sent, total })
      );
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

  const blocked =
    state?.limit != null
      ? t(`errors.${state.limit}`, { wait: later(state.retry_after ?? 3600) })
      : (state?.wait ?? 0) > 0
        ? t("errors.hourly_limit", { wait: later(state!.wait) })
        : null;
  const [over, setOver] = useState(false);
  const dropped = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const open =
      phase.kind === "ready" ||
      phase.kind === "second" ||
      phase.kind === "empty" ||
      phase.kind === "failed" ||
      phase.kind === "finished";
    if (!open || !agreed || (blocked !== null && phase.kind !== "finished")) {
      return;
    }
    const list = await filesOfEntries(droppedEntries(event.dataTransfer.items));
    await take(list);
  };
  const choose = () => {
    setPicking(true);
    picker.current?.click();
  };
  const at = trackOf(phase);

  return (
    <PageShell>
      <Cover>
        <CoverTitle title={t("title")} subtitle={t("subtitle")} />
      </Cover>
      <Sheet>
        <div className="space-y-6 pt-4">
          <div
            aria-live="polite"
            onDragOver={(event) => {
              if (me && event.dataTransfer.types.includes("Files")) {
                event.preventDefault();
                setOver(true);
              }
            }}
            onDragLeave={() => setOver(false)}
            onDrop={dropped}
            className={`rounded-2xl border-2 border-dashed p-5 transition-colors sm:p-7 ${over ? "border-acc bg-row-hi" : "border-acc/30 bg-row"}`}
          >
            <input
              ref={picker}
              type="file"
              className="hidden"
              onChange={chosen}
              {...{ webkitdirectory: "", directory: "" }}
              multiple
            />
            {at && (
              <div className="mb-6">
                <Stepper at={at} t={t} />
              </div>
            )}
            {!ready ? (
              <p className="text-muted">{t("checking")}</p>
            ) : !me ? (
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <FolderBadge />
                <div className="space-y-3">
                  <p className="text-xl font-medium text-lbl">{t("pick")}</p>
                  <p className="text-muted">{t("logInFirst")}</p>
                  <a href={LOGIN_URL} onClick={rememberPage} className="btn-primary text-base">
                    <LogIn aria-hidden size={18} />
                    {t("logIn")}
                  </a>
                  <Consent />
                </div>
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
                picking={picking}
                me={me}
                client={client}
                pickClient={pickClient}
                skipSecond={skipSecond}
              />
            )}
          </div>

          <Section title={t("differsTitle")}>
            <p className="mb-5 flex gap-3 rounded-xl bg-acc/10 px-4 py-3 text-lbl">
              <CalendarClock aria-hidden size={20} className="mt-0.5 shrink-0 text-acc" />
              <span>{t("monthNote")}</span>
            </p>
            <Compare t={t} />
            <p className="mt-4 text-muted">
              {t.rich("program", {
                link: (text) => (
                  <Link to="/download" className="link">
                    {text}
                  </Link>
                ),
              })}
            </p>
            <p className="mt-2 text-sm text-meta">{t("lazer")}</p>
          </Section>

          <Section title={t("stepsTitle")}>
            <ol className="space-y-4">
              {[
                t("steps.login"),
                t.rich("steps.folder", { path: () => <CopyPath t={t} /> }),
                t("steps.wait"),
              ].map((line, index) => (
                <li key={index} className="flex items-start gap-4 text-muted">
                  <span className="hit-circle hit-circle-sm">{index + 1}</span>
                  <span className="pt-1">{line}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-meta [overflow-wrap:anywhere]">{t("elsewhere")}</p>
            <p className="mt-1 text-sm text-meta [overflow-wrap:anywhere]">{t("wine")}</p>
          </Section>

          <Section title={t("sentTitle")}>
            <div aria-hidden className="flex h-4 overflow-hidden rounded-full bg-btn">
              <span className="w-[4%] min-w-3 bg-acc" />
              <span className="flex-1 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(var(--c-divider))_6px_8px)]" />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm">
              <span className="font-medium text-acc">{t("sentHead")}</span>
              <span className="text-meta">{t("sentRest")}</span>
            </div>
            <p className="mt-4 text-muted">{t("sent")}</p>
          </Section>
        </div>
      </Sheet>
    </PageShell>
  );
}

function PanelHead({ badge, title, hint }: { badge: ReactNode; title: string; hint: string }) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
      {badge}
      <div className="min-w-0">
        <p className="text-xl font-medium text-lbl">{title}</p>
        <p className="mt-1 text-sm text-meta">{hint}</p>
      </div>
    </div>
  );
}

function FolderBadge({ done = false, warn = false }: { done?: boolean; warn?: boolean }) {
  const Icon = done ? CheckCircle2 : warn ? AlertTriangle : FolderOpen;
  return (
    <span
      className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl ${done ? "bg-up/15 text-up" : warn ? "bg-down/15 text-down" : "bg-acc/15 text-acc"}`}
    >
      <Icon aria-hidden size={30} />
    </span>
  );
}

function Mark({ value }: { value: string | boolean }) {
  if (value === true) {
    return <Check aria-label="yes" size={18} className="text-up" />;
  }
  if (value === false) {
    return <Minus aria-label="no" size={18} className="text-faint" />;
  }
  return <span>{value}</span>;
}

function Compare({ t }: { t: Text }) {
  const rows =
    t.raw<{ what: string; site: string | boolean; program: string | boolean }[]>("compare");
  const heads = (
    <>
      <FileSearch aria-hidden size={15} className="text-acc" />
      {t("compareSite")}
    </>
  );
  const programHead = (
    <>
      <Monitor aria-hidden size={15} className="text-acc" />
      {t("compareProgram")}
    </>
  );
  return (
    <>
      <dl className="sm:hidden">
        {rows.map((row) => (
          <div key={row.what} className="border-t border-divider py-3 first:border-t-0">
            <dt className="text-lbl">{row.what}</dt>
            <dd className="mt-1.5 grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 text-sm text-muted">
              <span className="inline-flex items-center gap-1.5 text-meta">{heads}</span>
              <span>
                <Mark value={row.site} />
              </span>
              <span className="inline-flex items-center gap-1.5 text-meta">{programHead}</span>
              <span>
                <Mark value={row.program} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="hidden sm:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left">
            <thead>
              <tr className="text-sm text-meta">
                <th className="w-1/3 pb-2 font-normal" />
                <th className="pb-2 font-medium">
                  <span className="inline-flex items-center gap-1.5 text-lbl">
                    <FileSearch aria-hidden size={15} className="text-acc" />
                    {t("compareSite")}
                  </span>
                </th>
                <th className="pb-2 font-medium">
                  <span className="inline-flex items-center gap-1.5 text-lbl">
                    <Monitor aria-hidden size={15} className="text-acc" />
                    {t("compareProgram")}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.what} className="border-t border-divider align-top">
                  <th scope="row" className="py-2.5 pr-4 font-normal text-lbl">
                    {row.what}
                  </th>
                  <td className="py-2.5 pr-4 text-muted">
                    <Mark value={row.site} />
                  </td>
                  <td className="py-2.5 text-muted">
                    <Mark value={row.program} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ReportButton({ scan, t }: { scan: BrowserScan; t: Text }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed" | "wait">("idle");
  const send = async () => {
    if (status === "sending" || status === "sent") return;
    setStatus("sending");
    const text = scan.error ?? "";
    const error = /too long|timeout|timed out/i.test(text) ? "timeout" : /no replays|not found/i.test(text) ? "missing" : /invalid|corrupt/i.test(text) ? "invalid" : "failed";
    try {
      await api.scanReport(scan.stage ?? "", error);
      setStatus("sent");
    } catch (reason) {
      setStatus(reason instanceof ApiError && reason.status === 429 ? "wait" : "failed");
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted" role="status">
      {status !== "sent" && (
        <button type="button" className="link" disabled={status === "sending"} onClick={send}>
          {t("report")}
        </button>
      )}
      <span>{status === "sent" ? t("reportSent") : status === "failed" ? t("reportFailed") : status === "wait" ? t("reportWait") : t("reportHint")}</span>
    </div>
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
  picking: boolean;
  me: { id: number; username: string };
  client: Client | null;
  pickClient: (value: Client) => void;
  skipSecond: () => void;
}

function Panel({ phase, t, f, agreed, setAgreed, blocked, choose, me, picking, client, pickClient, skipSecond }: PanelProps) {
  const chooseButton = (label: string, disabled = false) => (
    <div className="space-y-2">
      <button
        type="button"
        onClick={choose}
        disabled={disabled || picking}
        className="btn-primary text-base disabled:cursor-not-allowed disabled:opacity-50"
      >
        <FolderOpen aria-hidden size={18} />
        {label}
      </button>
      {picking && (
        <p className="flex items-start gap-2 text-sm text-muted">
          <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-acc" />
          {t("opening")}
        </p>
      )}
    </div>
  );
  switch (phase.kind) {
    case "loading":
      return <p className="text-muted">{t("checking")}</p>;
    case "reading":
      return (
        <div>
          <p className="text-lbl">
            {t("reading", { done: f.whole(phase.done), total: f.whole(phase.total) })}
          </p>
          <Bar value={phase.total ? phase.done / phase.total : null} />
        </div>
      );
    case "sending":
      return (
        <div>
          <p className="text-lbl">
            {t("sending", { sent: f.size(phase.sent), total: f.size(phase.total) })}
          </p>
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
        <div>
          <PanelHead badge={<FolderBadge done />} title={t("done")} hint={t("doneHint")} />
          <div className="mt-4 space-y-3 sm:pl-[5.25rem]">
            {phase.scan.warning && <p className="text-sm text-meta">{t("picturesLater")}</p>}
            {phase.failed > 0 && (
              <p className="text-sm text-muted">{t("replaysFailed", { count: phase.failed })}</p>
            )}
            {phase.missing > 0 && (
              <div className="space-y-2">
                <p className="text-sm text-muted">
                  {t("replaysMissing", { count: phase.missing })}
                </p>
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
        </div>
      );
    case "second":
      return (
        <div>
          <PanelHead
            badge={<FolderBadge done />}
            title={t("secondFound", { count: phase.first.picked.length })}
            hint={t(phase.lazer ? "secondStable" : "secondLazer")}
          />
          <div className="mt-4 flex flex-wrap items-start gap-3 sm:pl-[5.25rem]">
            {chooseButton(t("chooseSecond"))}
            <button type="button" onClick={skipSecond} disabled={picking} className="btn-secondary text-base">
              {t("skipSecond")}
            </button>
          </div>
        </div>
      );
    case "empty":
      return (
        <div>
          <PanelHead
            badge={<FolderBadge warn />}
            title={t("noneOfYours", { name: me.username })}
            hint={t("emptyDetails", {
              replays: phase.reading.replays,
              others: phase.reading.others,
            })}
          />
          <div className="mt-4 sm:pl-[5.25rem]">{chooseButton(t("chooseOther"))}</div>
        </div>
      );
    case "failed":
      return (
        <div>
          <PanelHead badge={<FolderBadge warn />} title={t("failed")} hint={phase.message} />
          <div className="mt-4 sm:pl-[5.25rem]">
            {chooseButton(t("tryAgain"), !agreed || blocked !== null)}
            {phase.report && <ReportButton key={phase.report.id} scan={phase.report} t={t} />}
          </div>
        </div>
      );
    case "ready":
      return (
        <div>
          <PanelHead badge={<FolderBadge />} title={t("pick")} hint={t("dropHint")} />
          <div className="mt-4 min-w-0 space-y-4 sm:pl-[5.25rem]">
            <label className="flex cursor-pointer items-start gap-3 text-muted">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-acc"
              />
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
            <ClientChoice client={client} pick={pickClient} t={t} />
            {blocked && <p className="text-sm text-muted">{blocked}</p>}
            {chooseButton(t(client === "lazer" ? "chooseLazer" : "choose"), !agreed || blocked !== null || client === null)}
          </div>
        </div>
      );
  }
}
