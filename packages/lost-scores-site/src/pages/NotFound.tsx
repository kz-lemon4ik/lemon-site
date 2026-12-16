import { ArrowLeft } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router-dom";
import Art from "@/components/Art";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";
import { useNoIndex, useTitle } from "@/lib/title";
import "./NotFound.css";

function ComboBreak() {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 700 270" className="w-full overflow-visible fill-current font-semibold">
      <defs>
        <g id={id} transform="translate(82 0) skewX(-11)">
          <text x="275" y="241" fontSize="265" textAnchor="middle" letterSpacing="-8">
            404
          </text>
          <text x="503" y="234" fontSize="120">x</text>
        </g>
        <clipPath id={`${id}-top`}>
          <path d="M0 0H700V102L395 154 415 135 0 210Z" />
        </clipPath>
        <clipPath id={`${id}-bottom`}>
          <path d="M0 208 420 132 400 151 700 100V330H0Z" />
        </clipPath>
        <linearGradient id={`${id}-cut`} x1="35%" y1="0%" x2="60%" y2="100%">
          <stop stopColor="#ff847f" />
          <stop offset="46%" stopColor="#ff5068" />
          <stop offset="100%" stopColor="#f42a54" />
        </linearGradient>
      </defs>
      <g transform="rotate(-5 350 189)">
        <use href={`#${id}`} clipPath={`url(#${id}-top)`} />
        <use className="combo-bottom" href={`#${id}`} clipPath={`url(#${id}-bottom)`} />
        <g className="combo-slash" fill={`url(#${id}-cut)`}>
          <path d="M26 212 429 130 409 148 671 103 361 174 385 154Z" />
          <path d="M152 180 72 187 97 195Z M460 117 493 94 484 108Z M413 165 496 156 478 164Z M268 146 228 140 242 147Z M478 132 587 98 565 110Z M101 213 68 229 108 218Z" />
          <path d="M122 196 362 150 305 163Z M492 139 621 114 594 121Z" fill="#ffe3e1" />
        </g>
      </g>
    </svg>
  );
}

export default function NotFound() {
  const t = useSection("notFound");
  const f = useFormat();
  useTitle(t("title"));
  useNoIndex();
  return (
    <section className="not-found relative isolate grid place-items-center overflow-hidden text-center">
      <Art kind="hero" />
      <div className="combo">
        <ComboBreak />
        <p className="combo-stats flex items-center justify-center font-medium">
          <span className="combo-miss flex items-center gap-[0.3em] font-semibold">
            <svg aria-hidden viewBox="0 0 40 40" className="h-[0.9em] w-[0.9em] -rotate-[8deg]">
              <path d="M9 10 31 32 M31 10 9 32" stroke="#951937" strokeWidth="13" />
              <path d="M9 8 31 30 M31 8 9 30" stroke="#ffb5b4" strokeWidth="13" />
              <path d="M9 8 31 30 M31 8 9 30" stroke="#ff5268" strokeWidth="11" />
            </svg>
            {t("miss")}
          </span>
          <span aria-hidden className="h-[0.15em] w-[0.15em] rounded-full bg-current" />
          <span className="text-[0.8em]">{f.accuracy(99.75)}</span>
        </p>
        <h1 className="mt-4 text-[clamp(22px,2.1vw,32px)] font-medium leading-tight text-inherit">
          <span className="sr-only">404 </span>
          {t("heading")}
        </h1>
        <Link to="/" className="mt-2 inline-flex items-center gap-2 px-3 py-2.5 font-medium underline-offset-4 hover:underline sm:mt-3 sm:text-lg">
          <ArrowLeft aria-hidden size={19} strokeWidth={2.6} />
          {t("home")}
        </Link>
      </div>
    </section>
  );
}
