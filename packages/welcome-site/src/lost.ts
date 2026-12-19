import { setupTheme } from "./theme";

setupTheme(() => {});
document.querySelector<HTMLAnchorElement>(".skip-nav")!.href = "#pane-lost";
const label = document.querySelector<HTMLAnchorElement>("#language")!;
const query = new URLSearchParams(location.search).get("lang");
const ru = query === "ru" || (query !== "en" && /^ru(?:-|$)/i.test(navigator.language));
document.documentElement.lang = ru ? "ru" : "en";
document
  .querySelectorAll<HTMLAnchorElement>(".nav [data-page]")
  .forEach((a) => (a.search = ru ? "?lang=ru" : "?lang=en"));
label.href = location.pathname + (ru ? "?lang=en" : "?lang=ru");
label.title = ru ? "English" : "Русский";
label.hreflang = ru ? "en" : "ru";
label.setAttribute("aria-label", label.title);
if (ru) {
  document
    .querySelectorAll<HTMLElement>("[data-ru]")
    .forEach((el) => (el.textContent = el.dataset.ru!));
  document.querySelector(".lost-note p")!.textContent = "Страница не найдена";
  document.querySelector(".nav-home")!.setAttribute("aria-label", "Главная");
}
