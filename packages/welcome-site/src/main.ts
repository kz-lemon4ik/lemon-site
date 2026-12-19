import { resetCharts, setupMedia } from "./media";
import { address, labels, metadata, other, pages, slug, type Language, type Page } from "./pages";
import { smoothly } from "./smooth";
import { setupTheme } from "./theme";

const root = document.documentElement;
const bar = document.querySelector<HTMLElement>(".bar")!;
const menu = document.querySelector<HTMLElement>(".nav")!;
const nav = [...menu.querySelectorAll<HTMLAnchorElement>("[data-page]")];
const language = document.querySelector<HTMLAnchorElement>("#language")!;
const skip = document.querySelector<HTMLAnchorElement>(".skip-nav")!;
const cv = document.querySelector<HTMLAnchorElement>(".cv")!;
const nameButton = document.querySelector<HTMLButtonElement>(".name")!;
const projects = document.getElementById("project-list")!;
const more = document.querySelector<HTMLButtonElement>(".more-work")!;
const renderMedia = setupMedia();
const batchSize = 6;
let visible = batchSize;
let active: Page | undefined;
let lang: Language;
let mediaLanguage: Language | undefined;
const toggleTheme = setupTheme(updateHints);

function renderProjects() {
  const items = [...projects.querySelectorAll("li")];
  document.getElementById("pane-projects")!.classList.toggle("catalog", items.length >= 4);
  items.forEach((card, i) => (card.hidden = i >= visible));
  more.hidden = items.length <= visible;
}
more.onclick = () => {
  const next = projects.children[visible];
  visible += batchSize;
  renderProjects();
  next?.querySelector("h2 a")?.scrollIntoView({ block: "start" });
  next?.querySelector<HTMLAnchorElement>("h2 a")?.focus({ preventScroll: true });
};

function updateHints() {
  const ru = lang === "ru";
  const title =
    root.dataset.theme === "light"
      ? ru
        ? "Включить тёмную тему"
        : "Switch to dark theme"
      : ru
        ? "Включить светлую тему"
        : "Switch to light theme";
  nameButton.removeAttribute("title");
  nameButton.setAttribute("aria-description", title);
  for (const link of nav) {
    if (link.hasAttribute("aria-current")) link.setAttribute("aria-description", title);
    else link.removeAttribute("aria-description");
  }
}
function setMetadata(page: Page) {
  const { title, description, canonical, props, alternates } = metadata(page, lang);
  document.title = title;
  document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content = description;
  document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href = canonical;
  document
    .querySelectorAll<HTMLLinkElement>("link[hreflang]")
    .forEach((el) => (el.href = alternates[el.hreflang]));
  document.querySelectorAll<HTMLMetaElement>("meta[property]").forEach((el) => {
    const key = el.getAttribute("property")!;
    if (Object.hasOwn(props, key)) el.content = props[key];
  });
}
function applyLanguage(next: Language) {
  lang = next;
  root.lang = lang;
  menu.setAttribute("aria-label", lang === "ru" ? "Разделы" : "Main");
  document
    .querySelectorAll<HTMLElement>("[data-ru][data-en]")
    .forEach((el) => (el.textContent = el.dataset[lang]!));
  cv.href = address("/cv", lang);
  cv.title = lang === "ru" ? "Резюме" : "CV";
  nav[0].setAttribute("aria-label", labels["/"][lang]);
  language.hreflang = other(lang);
  language.setAttribute("aria-label", (language.title = lang === "en" ? "Русский" : "English"));
}
function getPage(url: URL): Page {
  const aliases: Record<string, Page> = {
    home: "/",
    about: "/links",
    blog: "/media",
    links: "/links",
    projects: "/projects",
    media: "/media",
  };
  const key = url.hash.slice(1);
  if (Object.hasOwn(aliases, key)) return aliases[key];
  return pages.find((p) => p === url.pathname) ?? "/";
}
function solid() {
  bar.classList.toggle("is-solid", document.body.scrollTop > 4);
}
function route() {
  const url = new URL(location.href);
  const page = getPage(url);
  const changed = active !== page;
  const requested = url.searchParams.get("lang");
  const next =
    requested === "ru" || requested === "en"
      ? requested
      : /^ru(?:-|$)/i.test(navigator.language)
        ? "ru"
        : "en";
  url.pathname = page;
  url.hash = "";
  url.searchParams.set("lang", next);
  if (url.href !== location.href) history.replaceState(null, "", url);
  if (next !== lang) applyLanguage(next);
  url.searchParams.set("lang", other(lang));
  language.href = url.href;
  root.classList.toggle("home", page === "/");
  root.dataset.page = slug(page);
  if (page !== "/") root.style.setProperty("--tab", String(pages.indexOf(page) - 1));
  if (page === "/media" && mediaLanguage !== lang) {
    renderMedia(lang);
    mediaLanguage = lang;
  }
  for (const [i, link] of nav.entries()) {
    const selected = pages[i] === page;
    const panel = document.getElementById("pane-" + link.dataset.page)!;
    link.href = address(pages[i], lang);
    panel.hidden = !selected;
    if (selected) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const main = document.getElementById("pane-" + slug(page))!;
  main.tabIndex = -1;
  skip.href = "#" + main.id;
  if (changed && active) main.focus({ preventScroll: true });
  if (changed) document.body.scrollTo(0, 0);
  active = page;
  updateHints();
  setMetadata(page);
  resetCharts();
  solid();
}
function standardClick(e: MouseEvent) {
  return (
    !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey
  );
}
for (const a of nav)
  a.addEventListener("click", (event) => {
    if (!standardClick(event)) return;
    event.preventDefault();
    if (a.hasAttribute("aria-current")) {
      void toggleTheme();
      return;
    }
    history.pushState(null, "", a.href);
    route();
  });
language.addEventListener("click", (event) => {
  if (!standardClick(event)) return;
  event.preventDefault();
  smoothly(() => {
    history.replaceState(null, "", language.href);
    route();
  });
});
skip.onclick = (event) => {
  event.preventDefault();
  if (active) document.getElementById("pane-" + slug(active))!.focus({ preventScroll: true });
  document.body.scrollTo(0, 0);
};
function hitsLetter(event: PointerEvent): boolean {
  const target = document.elementFromPoint(event.clientX, event.clientY);
  return !!target?.matches(".wordmark path") && nameButton.contains(target);
}

let pressedOnLetter = false;
nameButton.onpointerdown = (event) => {
  pressedOnLetter = event.isPrimary && hitsLetter(event);
};
nameButton.onpointerup = (event) => {
  pressedOnLetter &&= event.isPrimary && hitsLetter(event);
};
nameButton.onpointercancel = () => {
  pressedOnLetter = false;
};
nameButton.onclick = (event) => {
  const activate = event.detail === 0 || pressedOnLetter;
  pressedOnLetter = false;
  if (activate) void toggleTheme();
};
window.addEventListener("popstate", route);
window.addEventListener("hashchange", route);
document.body.addEventListener("scroll", solid, { passive: true });
renderProjects();
route();
document.fonts.ready.then(() => requestAnimationFrame(() => root.classList.add("ready")));
