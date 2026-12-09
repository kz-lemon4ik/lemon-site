import { CheckCircle2, ChevronsUp, Dumbbell, ExternalLink, Heart, HelpCircle, Hourglass, Zap } from "lucide-react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useSection, type SectionKey } from "@/lib/i18n";

const GRADES: Record<string, { file: string; name: string }> = {
  XH: { file: "SS-Silver", name: "Silver SS" },
  X: { file: "SS", name: "SS" },
  SH: { file: "S-Silver", name: "Silver S" },
  S: { file: "S", name: "S" },
  A: { file: "A", name: "A" },
  B: { file: "B", name: "B" },
  C: { file: "C", name: "C" },
  D: { file: "D", name: "D" },
};

export function Grade({ grade, large = false }: { grade: string | null; large?: boolean }) {
  const shown = grade ? GRADES[grade] : undefined;
  const size = large ? "h-7 w-14" : "h-5 w-10 sm:h-6 sm:w-12";
  if (!shown) {
    return <span aria-hidden className={`${size} shrink-0`} />;
  }
  return <img src={`/icons/grade-${shown.file}.svg`} alt={shown.name} title={shown.name} width={48} height={24} className={`${size} shrink-0`} />;
}

const INCREASE = "#ff6666";
const REDUCTION = "#b2ff66";
const AUTOMATION = "#66ccff";
const SYSTEM = "#ffcc22";

const MOD_ICONS: Record<string, [string, string]> = {
  HD: ["hidden", INCREASE],
  DT: ["double-time", INCREASE],
  NC: ["nightcore", INCREASE],
  HR: ["hard-rock", INCREASE],
  FL: ["flashlight", INCREASE],
  SD: ["sudden-death", INCREASE],
  PF: ["perfect", INCREASE],
  EZ: ["easy", REDUCTION],
  NF: ["no-fail", REDUCTION],
  HT: ["half-time", REDUCTION],
  SO: ["spun-out", AUTOMATION],
  TD: ["touch-device", SYSTEM],
};

function modName(mod: string): string {
  const file = MOD_ICONS[mod]?.[0];
  return file ? file.replace(/(^|-)(\w)/g, (_, gap: string, letter: string) => `${gap && " "}${letter.toUpperCase()}`) : mod;
}

function masked(url: string): CSSProperties {
  const mask = `url(${url}) center / contain no-repeat`;
  return { mask, WebkitMask: mask };
}

function Mod({ mod, small = false }: { mod: string; small?: boolean }) {
  const icon = MOD_ICONS[mod];
  const colour = icon?.[1] ?? SYSTEM;
  const ink = `color-mix(in srgb-linear, black, ${colour} 10%)`;
  return (
    <span title={modName(mod)} className={`relative inline-block shrink-0 ${small ? "h-[17px] w-[24px]" : "h-[23px] w-[33px]"}`} style={{ backgroundColor: colour, ...masked("/icons/mod-icon.svg") }}>
      {icon ? (
        <span className="absolute inset-0" style={{ backgroundColor: ink, ...masked(`/icons/mod-${icon[0]}.svg`) }} />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-[10px] font-semibold" style={{ color: ink }}>
          {mod}
        </span>
      )}
    </span>
  );
}

export const MOD_WIDTH = 37;

export function Mods({ mods, small = false }: { mods: string[]; small?: boolean }) {
  if (mods.length === 0) {
    return null;
  }
  return (
    <span role="img" aria-label={mods.map(modName).join(", ")} className="inline-flex flex-wrap gap-1">
      {mods.map((mod, index) => (
        <Mod key={`${mod}-${index}`} mod={mod} small={small} />
      ))}
    </span>
  );
}

export function MapLink({ map }: { map: string | null }) {
  const t = useSection("table");
  if (!map) {
    return null;
  }
  return (
    <a
      href={map}
      target="_blank"
      rel="noreferrer"
      aria-label={t("openMap")}
      title={t("openMap")}
      className="grid h-5 w-5 shrink-0 place-items-center self-center text-meta transition-[color,opacity] hover:text-lbl sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
    >
      <ExternalLink aria-hidden size={13} />
    </a>
  );
}

const STATUSES = new Set(["ranked", "approved", "qualified", "loved", "pending", "wip", "graveyard"]);

function statusName(status: string | null): string {
  return status && STATUSES.has(status) ? status : "unknown";
}

function StatusGlyph({ name }: { name: string }) {
  if (name === "ranked" || name === "approved") {
    return <ChevronsUp aria-hidden size={19} strokeWidth={2.6} className="text-ranked" />;
  }
  if (name === "loved") {
    return <Heart aria-hidden size={16} fill="currentColor" className="text-loved" />;
  }
  if (name === "practice") {
    return <Dumbbell aria-hidden size={17} className="text-meta" />;
  }
  return <HelpCircle aria-hidden size={17} className="text-meta" />;
}

export function StatusIcon({ status, practice = false }: { status: string | null; practice?: boolean }) {
  const t = useSection("table");
  const name = practice ? "practice" : statusName(status);
  const label = t(`status.${name}` as SectionKey<"table">);
  return (
    <span role="img" aria-label={label} title={label} className="grid place-items-center">
      <StatusGlyph name={name} />
    </span>
  );
}

export function LazerIcon({ mark, size = 15 }: { mark: 0 | 1 | 2; size?: number }) {
  const t = useSection("table");
  if (mark === 0) {
    return null;
  }
  const label = t(mark === 1 ? "lazer" : "lazerEarly");
  return (
    <span role="img" aria-label={label} title={label} className={`grid place-items-center ${mark === 1 ? "text-lazer" : "text-meta"}`}>
      <Zap aria-hidden size={size} fill="currentColor" strokeWidth={1.5} />
    </span>
  );
}

export function StatusMarks({ status, practice = false, lazer }: { status: string | null; practice?: boolean; lazer: 0 | 1 | 2 }) {
  if (lazer === 0) {
    return <StatusIcon status={status} practice={practice} />;
  }
  return (
    <span className="flex flex-col items-center gap-0.5">
      <StatusIcon status={status} practice={practice} />
      <LazerIcon mark={lazer} size={12} />
    </span>
  );
}

export function StatusLabel({ status }: { status: string | null }) {
  const t = useSection("table");
  const name = statusName(status);
  return (
    <span className="inline-flex items-center gap-1.5 text-meta">
      <StatusGlyph name={name} />
      {t(`status.${name}` as SectionKey<"table">)}
    </span>
  );
}

export function CheckMark({ verified }: { verified: boolean }) {
  const t = useSection("check");
  const label = verified ? `${t("verified")}. ${t("verifiedHint")}` : `${t("checking")}. ${t("checkingHint")}`;
  const Icon = verified ? CheckCircle2 : Hourglass;
  return (
    <span role="img" aria-label={label} title={label} className="inline-grid place-items-center">
      <Icon aria-hidden size={verified ? 20 : 17} className={verified ? "text-up" : "text-meta"} />
    </span>
  );
}

export function Check({ verified, linked = false }: { verified: boolean; linked?: boolean }) {
  const t = useSection("check");
  const look = verified ? "chip bg-up/10 text-up" : "chip bg-btn text-meta";
  const text = verified ? t("verified") : t("checking");
  const hint = verified ? t("verifiedHint") : t("checkingHint");
  if (linked) {
    return (
      <Link to="/faq#verified" title={`${hint}. ${t("more")}`} className={`${look} transition-colors hover:brightness-125`}>
        {text}
      </Link>
    );
  }
  return (
    <span className={look} title={hint}>
      {text}
    </span>
  );
}
