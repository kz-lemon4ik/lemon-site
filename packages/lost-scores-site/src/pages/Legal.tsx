import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Cover, CoverTitle, PageShell, Sheet } from "@/components/Layout";
import { CONTACT } from "@/lib/author";
import { renderRich, useSection, type Parts } from "@/lib/i18n";
import { useTitle } from "@/lib/title";

interface Part {
  title: string;
  text: string[];
}

const PARTS: Parts = {
  mail: () => (
    <a href={`mailto:${CONTACT}`} className="link">
      {CONTACT}
    </a>
  ),
};

function Legal({ section }: { section: "privacy" | "terms" }) {
  const t = useSection(section);
  useTitle(t("title"));
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash]);
  const parts = t.raw<Part[]>("sections");
  return (
    <PageShell>
      <Cover>
        <CoverTitle title={t("title")} subtitle={t("subtitle")} />
      </Cover>
      <Sheet>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
          <div className="max-w-3xl space-y-7 pt-4 leading-relaxed text-muted">
            <section className="rounded-xl bg-row px-5 py-4">
              <h2 className="text-lg">{t("shortTitle")}</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                {t.raw<string[]>("short").map((line) => (
                  <li key={line}>{renderRich(line, PARTS)}</li>
                ))}
              </ul>
            </section>
            {parts.map((part, index) => (
              <section key={part.title} id={`s${index + 1}`} className="scroll-mt-28">
                <h2 className="text-lg">
                  {index + 1}. {part.title}
                </h2>
                <div className="mt-2 space-y-3">
                  {part.text.map((paragraph) => (
                    <p key={paragraph}>{renderRich(paragraph, PARTS)}</p>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <nav aria-label={t("contents")} className="hidden pt-5 lg:sticky lg:top-28 lg:block lg:self-start">
            <p className="pb-2 text-sm font-semibold text-lbl">{t("contents")}</p>
            <ol className="space-y-1 border-l border-divider pl-3 text-sm">
              {parts.map((part, index) => (
                <li key={part.title}>
                  <a href={`#s${index + 1}`} className="block py-0.5 text-muted transition-colors hover:text-lbl">
                    {part.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </Sheet>
    </PageShell>
  );
}

export function Terms() {
  return <Legal section="terms" />;
}

export default function Privacy() {
  return <Legal section="privacy" />;
}
