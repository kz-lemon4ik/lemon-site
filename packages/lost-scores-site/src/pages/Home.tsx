import { ChevronDown, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Art from "@/components/Art";
import ShareBadge from "@/components/ShareBadge";
import { api, type ScanPage } from "@/lib/api";
import { AUTHOR } from "@/lib/author";
import { useAuth } from "@/lib/auth";
import { useFormat } from "@/lib/format";
import { useSection, type Words } from "@/lib/i18n";
import { useMotion } from "@/lib/motion";
import { detectPlatform, PLATFORM_NAMES, type Platform } from "@/lib/platform";
import { useRelease } from "@/lib/release";
import { useTheme } from "@/lib/theme";
import { useTitle } from "@/lib/title";

type Text = Words<"home">;

function DownloadButton({ platform, t }: { platform: Platform | null; t: Text }) {
  const f = useFormat();
  const release = useRelease();
  const file = platform && release.status === "ready" ? release.release.files[platform] : undefined;
  const label = platform ? t("downloadFor", { system: PLATFORM_NAMES[platform] }) : t("download");
  if (file && release.status === "ready") {
    return (
      <span className="flex flex-col items-center gap-1.5">
        <a href={file.url} className="btn-primary">
          <Download aria-hidden size={20} />
          {label}
        </a>
        <span className="text-xs text-muted">{t("version", { version: release.release.version, size: f.size(file.size) })}</span>
      </span>
    );
  }
  return (
    <Link to="/download" className="btn-primary">
      <Download aria-hidden size={20} />
      {label}
    </Link>
  );
}

function OtherPlatforms({ platform, t }: { platform: Platform | null; t: Text }) {
  if (!platform) {
    return <>{t("allSystems")}</>;
  }
  const others = (Object.keys(PLATFORM_NAMES) as Platform[]).filter((other) => other !== platform);
  return (
    <>
      {t("alsoFor")}{" "}
      {others.map((other, index) => (
        <span key={other}>
          {index > 0 && t("and")}
          <Link to={`/download#${other}`} className="link">
            {PLATFORM_NAMES[other]}
          </Link>
        </span>
      ))}
    </>
  );
}

type Banner = ScanPage | "failed" | null;

const HALL_PICK = 10;

function useBanner(): Banner {
  const { me, ready } = useAuth();
  const [banner, setBanner] = useState<Banner>(null);
  useEffect(() => {
    if (!ready) {
      return;
    }
    const controller = new AbortController();
    const one = (id: number) => api.player(String(id), { offset: 0, limit: 1 }, controller.signal);
    const pick = async (): Promise<ScanPage> => {
      if (me) {
        try {
          return await one(me.id);
        } catch (error) {
          if (controller.signal.aborted) {
            throw error;
          }
        }
      }
      const hall = await api.rankings({ top: "lost", gained: false }, 0, HALL_PICK, controller.signal);
      const others = hall.rows.map((row) => row.user_id).filter((id) => id !== AUTHOR.id);
      const pool = others.length > 0 ? others : [AUTHOR.id];
      return one(pool[Math.floor(Math.random() * pool.length)]);
    };
    pick().then(
      (page) => setBanner(page),
      () => {
        if (!controller.signal.aborted) {
          setBanner("failed");
        }
      },
    );
    return () => controller.abort();
  }, [me, ready]);
  return banner;
}

function LiveBadge({ page, t }: { page: Banner; t: Text }) {
  const light = useTheme().theme === "light";
  const shown = page !== null && page !== "failed" ? page : null;
  const name = shown?.metadata.user_identifier ?? AUTHOR.name;
  return (
    <Link
      to={`/u/${shown?.metadata.user_id ?? AUTHOR.id}`}
      aria-label={t("profileOf", { name })}
      className={`mx-auto block w-full max-w-xl rounded-[3cqw] transition-transform duration-300 [container-type:inline-size] hover:-translate-y-1 ${light ? "shadow-[0_18px_50px_rgba(30,20,60,0.16)] ring-1 ring-black/5" : "shadow-[0_18px_50px_rgba(0,0,0,0.55)]"}`}
    >
      {page === null && <div className="aspect-[26/7] w-full animate-pulse rounded-[3cqw] bg-card/70" />}
      {page === "failed" && <img src="/images/share-badge.webp" width={1040} height={280} alt={t("sampleCard")} className="w-full rounded-[3cqw]" />}
      {shown && <ShareBadge page={shown} />}
    </Link>
  );
}

export default function Home() {
  const t = useSection("home");
  useTitle();
  const banner = useBanner();
  const { theme } = useTheme();
  const [platform] = useState(detectPlatform);

  const { enabled: moving } = useMotion();
  const light = theme === "light";
  const shot = light ? "program-light" : "program";
  const program = (
    <div className={`rounded-[1.6rem] p-2.5 sm:p-3 ${light ? "bg-white shadow-[0_24px_60px_rgba(30,20,60,0.16)] ring-1 ring-black/5" : "bg-[#141318] ring-1 ring-black/10"}`}>
      <img
        src={`/images/${shot}.webp`}
        srcSet={`/images/${shot}.webp 1480w, /images/${shot}-2x.webp 2960w`}
        sizes="(min-width: 1200px) 1152px, 100vw"
        width={1480}
        height={800}
        loading="lazy"
        alt={t("window", { name: AUTHOR.name })}
        className="w-full rounded-2xl"
      />
    </div>
  );

  return (
    <>
      <section className="relative isolate flex min-h-screen items-center overflow-hidden">
        <Art kind="hero" moving />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-bg/0 via-bg/30 to-bg" />
        <div className="page-enter mx-auto w-full max-w-3xl px-4 py-28 text-center">
          <h1 className="text-[clamp(2rem,9.4vw,2.6rem)] leading-[1.05] text-hero sm:text-6xl">
            <span className="text-osu">osu!</span> Scans
            <img src="/lemon.svg" alt="" width={56} height={56} className="ml-2 inline-block h-[0.95em] w-[0.95em] align-[-0.12em]" />
          </h1>
          <p className="mt-5 text-xl font-medium text-lbl sm:text-2xl">
            {t.rich("tagline", { pp: (text) => <span className="text-osu">{text}</span> })}
          </p>
          <p className="mx-auto mt-3 max-w-xl text-hero-dim sm:text-lg">{t("intro")}</p>
          <div className="mt-8 flex flex-wrap items-start justify-center gap-3">
            <DownloadButton platform={platform} t={t} />
            <Link to="/rankings" className="btn-secondary">
              Hall of Copium
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted">
            <OtherPlatforms platform={platform} t={t} /> · {t("free")}
          </p>
          <p className="mx-auto mt-8 max-w-xl border-t border-divider pt-4 text-sm text-meta">
            {t.rich("notice", {
              terms: (text) => (
                <Link to="/terms" className="link">
                  {text}
                </Link>
              ),
            })}
          </p>
        </div>
        <div className="absolute inset-x-0 bottom-6 flex justify-center">
          <a
            href="#how"
            aria-label={t("toHow")}
            onClick={(event) => {
              event.preventDefault();
              document.getElementById("how")?.scrollIntoView({ behavior: moving ? "smooth" : "auto", block: "start" });
            }}
            className="animate-bounce text-muted hover:text-lbl"
          >
            <ChevronDown aria-hidden size={28} />
          </a>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-page scroll-mt-20 px-4 pb-6 pt-10 sm:px-6 sm:pt-14">
        <h2 className="text-3xl">{t("howTitle")}</h2>
        <p className="mt-1 text-muted">{t("howHint")}</p>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {t.raw<{ title: string; text: string }[]>("steps").map((step, index) => (
            <li key={step.title} className="rounded-2xl bg-card p-5 sm:p-6">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-btn font-semibold text-acc">{index + 1}</span>
              <h3 className="mt-3 text-xl">{step.title}</h3>
              <p className="mt-1 text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10">{program}</div>
        <div className="mt-10">
          <LiveBadge page={banner} t={t} />
        </div>
      </section>
    </>
  );
}
