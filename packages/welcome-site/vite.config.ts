import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { mediaReport } from "./src/media";
import {
  address,
  languages,
  metadata,
  origin,
  other,
  pages,
  slug,
  type Language,
  type Page,
} from "./src/pages";
import stats from "./src/stats.json";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const read = (path: string) => readFileSync(here(path), "utf8");
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

function markup(page: Page, lang: Language) {
  const { title, description, canonical, props, alternates } = metadata(page, lang);
  return [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${canonical}">`,
    ...Object.entries(props).map(([k, v]) => `<meta property="${k}" content="${escape(v)}">`),
    ...Object.entries(alternates).map(
      ([code, url]) => `<link rel="alternate" hreflang="${code}" href="${url}">`
    ),
  ].join("\n");
}

function render(template: string, page: Page, lang: Language) {
  const alt = other(lang);
  const tag = lang === "en" ? "Русский" : "English";
  let html = template
    .replace(/<title>.*?<\/title>/, () => markup(page, lang))
    .replace(
      /<html[^>]*>/,
      `<html lang="${lang}" class="${page === "/" ? "home" : ""}" data-theme="dark" data-page="${slug(page)}" style="--tab:${Math.max(0, pages.indexOf(page) - 1)}">`
    )
    .replace(
      /<main ([^>]+)>/g,
      (_, attrs: string) =>
        `<main ${attrs.replace(/ hidden(?:="")?/g, "")}${attrs.includes('id="pane-' + slug(page) + '"') ? "" : " hidden"}>`
    )
    .replace(/<a\b[^>]*data-page="(\w+)"[^>]*>/g, (whole, id: string) => {
      const path = pages.find((p) => slug(p) === id)!;
      return whole
        .replace(/href="[^"]+"/, `href="${address(path, lang)}"`)
        .replace(/>$/, path === page ? ' aria-current="page">' : ">");
    })
    .replace(
      /<a\b[^>]*id="language"[^>]*>/,
      `<a id="language" class="nav-language" href="${address(page, alt)}" hreflang="${alt}" aria-label="${tag}" title="${tag}">`
    )
    .replace('href="/cv"', `href="/cv?lang=${lang}"`)
    .replace('href="#pane-index"', `href="#pane-${slug(page)}"`)
    .replace(/(<[^>]+\bdata-(?:ru|en)="[^"]*"[^>]*>)[^<]*/g, (whole, open: string) => {
      const text = open.match(new RegExp("data-" + lang + '="([^"]*)"'))?.[1];
      return text === undefined ? whole : open + text;
    });
  if (lang === "ru")
    html = html
      .replace('aria-label="Main"', 'aria-label="Разделы"')
      .replace('aria-label="Home"', 'aria-label="Главная"');
  if (page === "/media") {
    const report = mediaReport(lang, false);
    html = html
      .replace(
        '<div id="comparison"></div>',
        () => '<div id="comparison">' + report.overview + "</div>"
      )
      .replace(
        '<div id="expanded"></div>',
        () => '<div id="expanded">' + report.expanded + "</div>"
      )
      .replace('<span class="period"></span>', `<span class="period">${report.range}</span>`)
      .replace('<span class="openLabel"></span>', `<span class="openLabel">${report.open}</span>`)
      .replace(
        '<span class="closeLabel"></span>',
        `<span class="closeLabel">${report.close}</span>`
      );
  }
  return html;
}

function cv(template: string, lang: Language) {
  return lang === "ru"
    ? template
        .replace('<html lang="en">', '<html lang="ru">')
        .replace("CV available on request", "Резюме по запросу")
    : template;
}

function middleware(preview: boolean) {
  return (
    req: { url?: string; headers: { "accept-language"?: string } },
    _res: unknown,
    next: () => void
  ) => {
    const u = new URL(req.url ?? "/", "http://localhost");
    const path = pages.find((page) => page === u.pathname);
    const preferred = u.searchParams.get("lang") || req.headers["accept-language"]?.slice(0, 2);
    if (path || u.pathname === "/cv") {
      const prefix = preview && preferred === "ru" ? "/ru" : "";
      const entry = path ? (preview ? slug(path) : "index") : "cv";
      req.url = prefix + "/" + entry + ".html" + u.search;
    }
    next();
  };
}

function site(): Plugin {
  return {
    name: "welcome-pages",
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        const base = html.replace(/<template data-partial="(\w+)"><\/template>/g, (_, part) =>
          read("src/partials/" + part + ".html")
        );
        if (!ctx.server || ctx.path.endsWith("404.html")) return base;
        const url = new URL(ctx.originalUrl ?? ctx.path, "http://localhost");
        const lang = url.searchParams.get("lang") === "ru" ? "ru" : "en";
        if (ctx.path.endsWith("cv.html")) return cv(base, lang);
        return render(base, pages.find((p) => p === url.pathname) ?? "/", lang);
      },
    },
    configureServer(server) {
      server.middlewares.use(middleware(false));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware(true));
    },
    writeBundle() {
      if (
        stats.dates.length !== 28 ||
        stats.dates.some(
          (day, i) =>
            !Number.isFinite(Date.parse(day)) ||
            (i > 0 && Date.parse(day) - Date.parse(stats.dates[i - 1]) !== 86400000)
        )
      ) {
        throw new Error("Media dates must cover 28 consecutive days");
      }
      for (const series of [
        stats.tiktok.daily,
        stats.youtube.daily,
        stats.telegram.daily,
        stats.telegram.shares,
      ]) {
        if (
          series.length !== stats.dates.length ||
          series.some((n) => !Number.isSafeInteger(n) || n < 0)
        ) {
          throw new Error("Incomplete media series");
        }
      }
      const template = read("dist/index.html");
      const resume = read("dist/cv.html");
      const urls = [];
      for (const lang of languages) {
        const dir = lang === "en" ? "dist" : "dist/ru";
        mkdirSync(here(dir), { recursive: true });
        for (const page of pages) {
          const html = render(template, page, lang);
          writeFileSync(here(dir + "/" + slug(page) + ".html"), html);
          urls.push("<url><loc>" + origin + address(page, lang) + "</loc></url>");
        }
        writeFileSync(here(dir + "/cv.html"), cv(resume, lang));
      }
      writeFileSync(
        here("dist/sitemap.xml"),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls.join("\n") +
          "\n</urlset>\n"
      );
    },
  };
}
export default defineConfig({
  plugins: [site()],
  appType: "mpa",
  build: {
    rollupOptions: {
      input: { index: here("index.html"), cv: here("cv.html"), lost: here("404.html") },
    },
  },
});
