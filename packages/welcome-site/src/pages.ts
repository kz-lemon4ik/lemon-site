import copy from "./metadata.json";

export const languages = ["en", "ru"] as const;
export type Language = (typeof languages)[number];
export type Page = keyof typeof copy;
export const pages = Object.keys(copy) as Page[];
export const origin = "https://lemon4ik.kz";
export const labels = {
  "/": { en: "Home", ru: "Главная" },
  "/links": { en: "Links", ru: "Ссылки" },
  "/projects": { en: "Projects", ru: "Проекты" },
  "/media": { en: "Media", ru: "Медиа" },
};
export const other = (lang: Language): Language => (lang === "en" ? "ru" : "en");
export const slug = (page: Page) => page.slice(1) || "index";
export const address = (page: string, lang: Language) => page + "?lang=" + lang;
export function metadata(page: Page, lang: Language) {
  const [title, description] = copy[page][lang];
  const locale = { ru: "ru_RU", en: "en_US" };
  const canonical = origin + address(page, lang);
  const picture = page === "/media" ? "/og-media-" + lang + ".jpg" : "/og.jpg";
  const props: Record<string, string> = {
    "og:site_name": "KZ_Lemon4ik",
    "og:type": "website",
    "og:title": title,
    "og:description": description,
    "og:url": canonical,
    "og:locale": locale[lang],
    "og:locale:alternate": locale[other(lang)],
    "og:image": origin + picture,
    "og:image:alt": page === "/media" ? title : "Lemon",
    "og:image:type": "image/jpeg",
    "og:image:width": "1200",
    "og:image:height": "630",
  };
  const alternates: Record<string, string> = {
    en: origin + address(page, "en"),
    ru: origin + address(page, "ru"),
    "x-default": origin + page,
  };
  return { title, description, canonical, props, alternates };
}
