import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ConfirmButton from "@/components/ConfirmButton";
import { Cover, CoverTitle, PageShell, Sheet } from "@/components/Layout";
import { Message, Spinner } from "@/components/States";
import { api, type Pictures as Gallery, type Picture } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSection } from "@/lib/i18n";
import { pictureSections, shownWidth } from "@/lib/pictures";
import { useTitle } from "@/lib/title";

type Copy = "idle" | "copied" | "failed";

function PictureCard({ picture, section }: { picture: Picture; section: string }) {
  const t = useSection("pictures");
  const [copy, setCopy] = useState<Copy>("idle");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (copy === "idle") {
      return;
    }
    const timer = setTimeout(() => setCopy("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copy]);
  const name = t(`kinds.${picture.kind}`);
  return (
    <figure style={{ maxWidth: shownWidth(picture) }}>
      <figcaption className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg text-lbl">{name}</h3>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-small px-3 py-1.5"
            onClick={() =>
              navigator.clipboard.writeText(picture.url).then(
                () => setCopy("copied"),
                () => setCopy("failed")
              )
            }
          >
            {copy === "copied" ? t("copied") : copy === "failed" ? t("copyFailed") : t("copy")}
          </button>
          <a href={`${picture.url}?download=1`} className="btn-small px-3 py-1.5">
            {t("download")}
          </a>
        </div>
      </figcaption>
      <a href={picture.url} target="_blank" rel="noreferrer" className="mt-3 block">
        <img
          src={picture.url}
          width={picture.width}
          height={picture.height}
          alt={`${section}: ${name}`}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          className={`h-auto w-full rounded-xl bg-row ${loaded ? "" : "animate-pulse motion-reduce:animate-none"}`}
        />
      </a>
    </figure>
  );
}

export default function Pictures() {
  const t = useSection("pictures");
  const { id = "" } = useParams();
  const { me } = useAuth();
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    api.pictures(id, controller.signal).then(setGallery, () => {
      if (!controller.signal.aborted) {
        setFailed(true);
      }
    });
    return () => controller.abort();
  }, [id, version]);
  const name = gallery?.username ?? null;
  const title = name ? t("title", { name }) : t("titleNoName");
  useTitle(title);
  const owner = me !== null && String(me.id) === id;
  const [removeFailed, setRemoveFailed] = useState(false);
  const images = gallery?.images ?? [];
  return (
    <PageShell>
      <Cover>
        <CoverTitle title={title} subtitle={t("subtitle")} />
      </Cover>
      <Sheet>
        {failed ? (
          <Message title={t("missing")} />
        ) : !gallery ? (
          <Spinner />
        ) : images.length === 0 ? (
          <Message title={t("empty")}>{t("emptyText")}</Message>
        ) : (
          pictureSections(images).map((section) => (
            <section
              key={section.id}
              className="mt-8 space-y-6 border-t border-divider pt-6 first:mt-0 first:border-t-0 first:pt-4"
            >
              <h2 className="text-2xl">{t(`sections.${section.id}`)}</h2>
              {section.images.map((picture) => (
                <PictureCard
                  key={picture.url}
                  picture={picture}
                  section={t(`sections.${section.id}`)}
                />
              ))}
            </section>
          ))
        )}
        {gallery && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4">
            <Link to={`/u/${encodeURIComponent(id)}`} className="btn-small px-3 py-1.5">
              {t("profile")}
            </Link>
            {owner && images.length > 0 && (
              <ConfirmButton
                label={t("remove")}
                confirmText={t("removeConfirm")}
                run={async () => {
                  const removed = await api.removePictures().then(
                    () => true,
                    () => false
                  );
                  setRemoveFailed(!removed);
                  if (removed) {
                    setVersion((value) => value + 1);
                  }
                }}
              />
            )}
            {removeFailed && <p className="w-full text-sm text-down">{t("removeFailed")}</p>}
          </div>
        )}
      </Sheet>
    </PageShell>
  );
}
