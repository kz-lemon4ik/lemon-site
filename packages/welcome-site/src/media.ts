import countries from "./countries.json";
import type { Language } from "./pages";
import profiles from "./profiles.json";
import mediaStats from "./stats.json";

type Platform = keyof typeof profiles;
type Country = keyof typeof countries;
type Percent = number | string | null | undefined;
type Audience = { age: (number | null)[]; men: number; geo: Record<string, Percent> };
type Column = [string, Percent, Percent];
const keys: Platform[] = ["tiktok", "youtube", "telegram"];
const { tiktok: tt, youtube: yt, telegram: tg } = mediaStats;
const dates = mediaStats.dates;
const time = (i: number) => new Date(dates[i] + "T12:00:00Z");
const sum = (arr: number[]) => arr.reduce((s, n) => s + n, 0);
const region: Country[] = ["ru", "kz", "ua"];
const extraRegions: Country[] = ["de", "by", "nl", "us", "pl", "gb", "uz", "kg", "se"];
const nameOf = (k: Platform) => profiles[k].name;

export function mediaReport(lang: Language, narrow: boolean) {
  const t = (ru: string, en: string) => (lang === "ru" ? ru : en);
  const locale = t("ru-RU", "en-GB");
  const number = (n: number, dec = 1) => n.toLocaleString(locale, { maximumFractionDigits: dec });
  const compact = (n: number) =>
    n >= 1e6
      ? number(n / 1e6) + t(" млн", "M")
      : n >= 1000
        ? number(n / 1e3) + t(" тыс.", "K")
        : number(n, 0);
  const pct = (n: Percent) =>
    n === "<1"
      ? "&lt;1%"
      : n == null
        ? '<span class="empty" aria-label="' + t("Нет данных", "No data") + '">—</span>'
        : number(Number(n)) + "%";
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const dayFmt = dayFormat(lang);
  const views = t("Просмотры", "Views");
  const average = t("В среднем за день", "Daily average");
  const shareLabel = t("Пересылки", "Shares");
  const range = fmt.formatRange(time(0), time(dates.length - 1));
  const ageLabel = t("18–34 года", "Ages 18–34");
  const gender = t("Мужчины", "Men");
  const bases = [
    t("Подписчики TikTok", "TikTok followers"),
    t("Просмотры YouTube", "YouTube views"),
  ];
  const extraFacts = {
    tiktok: [[t("Лайки", "Likes"), compact(tt.likes)]],
    youtube: [
      [t("Зрители", "Viewers"), compact(yt.viewers)],
      [t("Часы просмотра", "Watch hours"), compact(yt.hours)],
    ],
    telegram: [[t("Пересылки в день", "Daily shares"), number(sum(tg.shares) / dates.length, 0)]],
  };
  const sourceLabel = (key: Platform) => {
    const label = key === "telegram" ? nameOf(key) : bases[keys.indexOf(key)];
    return (
      '<span class="sourceIcon" role="img" aria-label="' +
      label +
      '" title="' +
      label +
      '">' +
      profiles[key].icon +
      "</span>"
    );
  };
  const flag = (k: Country) =>
    '<span class="country" title="' +
    countries[k][lang] +
    '" aria-label="' +
    countries[k][lang] +
    '"><img class="flag" alt="" width="21" height="15" src="/flags/' +
    k +
    '.svg"><span>' +
    k.toUpperCase() +
    "</span></span>";
  function profile(key: Platform) {
    const d = mediaStats[key],
      { name, icon, url } = profiles[key];
    const people = t("подписчиков", key === "tiktok" ? "followers" : "subscribers");
    const label = key === "tiktok" ? compact(d.total) : number(d.total, 0);
    return `<a href="${url}" target="_blank" rel="noopener" class="profileLink ${key}" title="${name} · KZ_Lemon4ik" aria-label="${name} · KZ_Lemon4ik · ${label} ${people}">
 <span class="photoWrap"><img class="photo" width="82" height="82" alt="" src="/profiles/${key}.jpg">${icon}</span>
 <span class="siteName">${name}</span><span class="count">${label} <span>${people}</span></span></a>`;
  }
  function chart(key: Platform) {
    const data = mediaStats[key].daily;
    const high = Math.max(1, ...data);
    const pts = data.map((n, i) => [
      Math.round(((i * 300) / (data.length - 1)) * 100) / 100,
      +(52 - (47 * n) / high).toFixed(2),
    ]);
    const points = pts.map((p) => p.join(",")).join(" ");
    const path = "M" + points.replaceAll(" ", " L");
    return (
      '<div class="trend ' +
      key +
      '" data-key="' +
      key +
      '" role="slider" tabindex="0" aria-label="' +
      nameOf(key) +
      " · " +
      t("Просмотры по дням", "Daily views") +
      '" aria-valuemin="1" aria-valuemax="' +
      data.length +
      '" aria-valuenow="' +
      data.length +
      '" aria-valuetext="' +
      dayFmt.format(time(data.length - 1)) +
      " · " +
      number(data[data.length - 1], 0) +
      '"><svg viewBox="0 0 300 56" preserveAspectRatio="none" aria-hidden="true"><path class="wash" d="' +
      path +
      ' L300 55H0Z"/><polyline points="' +
      points +
      '" vector-effect="non-scaling-stroke"/></svg><i class="marker"></i><b class="point"></b><span class="reading" aria-hidden="true"></span></div>'
    );
  }
  function chartCell(k: Platform) {
    const values = mediaStats[k].daily;
    return (
      '<div class="volume ' +
      k +
      '"><div class="reach"><span class="total">' +
      compact(sum(values)) +
      "</span><span>" +
      compact(sum(values) / values.length) +
      "</span></div>" +
      chart(k) +
      extraFor(k) +
      "</div>"
    );
  }
  const pctVal = (d: Audience, i: number) =>
    [Number(d.age[1]) + Number(d.age[2]), d.men, ...region.map((c) => d.geo[c])][i];
  function audienceRow(k: Platform) {
    const d = mediaStats[k];
    if (k === "telegram")
      return (
        '<div class="tgSummary"><div><small>' +
        shareLabel +
        "</small><b>" +
        number(sum(tg.shares)) +
        "</b></div><div><small>" +
        t("Пик просмотров", "Peak daily views") +
        "</small><b>" +
        compact(Math.max(...d.daily)) +
        "</b></div></div>"
      );
    const base = bases[keys.indexOf(k)];
    return (
      '<div class="audience">' +
      [0, 1, 2, 3, 4]
        .map(
          (i) =>
            '<div class="value" title="' +
            base +
            '">' +
            pct(pctVal(mediaStats[k], i)) +
            '<span class="sr-only"> · ' +
            base +
            "</span></div>"
        )
        .join("") +
      "</div>"
    );
  }
  const desktop = () => {
    const head =
      '<div class="compareHead"><div></div><div class="volumeLabels"><span>' +
      views +
      "</span><span>" +
      average +
      '</span></div><div class="groupLabels"><span>' +
      ageLabel +
      "</span><span>" +
      gender +
      "</span>" +
      region.map(flag).join("") +
      "</div></div>";
    return (
      head +
      keys
        .map((k) => '<div class="network">' + profile(k) + chartCell(k) + audienceRow(k) + "</div>")
        .join("")
    );
  };
  const mobile = () => {
    const cells = (a: string[], c = "") =>
      '<div class="triple ' + c + '">' + a.map((n) => "<div>" + n + "</div>").join("") + "</div>";
    const line = (l: string, a: string[], c = "") =>
      '<div class="mobileLine ' +
      c +
      '"><div class="lineTitle">' +
      l +
      "</div>" +
      cells(a) +
      "</div>";
    const cards = '<div class="profileStrip">' + keys.map(profile).join("") + "</div>";
    const summary =
      line(
        views,
        keys.map((k) => compact(sum(mediaStats[k].daily))),
        "lead"
      ) +
      cells(keys.map(chart), "graphs") +
      line(
        average,
        keys.map((k) => compact(sum(mediaStats[k].daily) / dates.length))
      );
    const lineItem = ([label, v1, v2]: Column, extra = false) =>
      '<div class="audRow' +
      (extra ? " extraRow" : "") +
      '"><div>' +
      label +
      "</div>" +
      [v1, v2]
        .map(
          (v, i) =>
            '<div title="' +
            bases[i] +
            '">' +
            pct(v) +
            '<span class="sr-only"> · ' +
            bases[i] +
            "</span></div>"
        )
        .join("") +
      "</div>";
    const rows =
      [ageLabel, gender, ...region.map(flag)]
        .map((s, i) => lineItem([s, pctVal(tt, i), pctVal(yt, i)]))
        .join("") + [...extendedColumns(), ...geography()].map((a) => lineItem(a, true)).join("");
    const header =
      '<div class="audRow audTitle"><div>' +
      t("Аудитория", "Audience") +
      "</div><div>" +
      sourceLabel("tiktok") +
      "</div><div>" +
      sourceLabel("youtube") +
      "</div></div>";
    return (
      cards +
      summary +
      '<div class="extraStrip">' +
      keys.map(extraFor).join("") +
      '</div><div class="mobileAudience">' +
      header +
      rows +
      '<div class="tgSummary">' +
      sourceLabel("telegram") +
      "<small>" +
      shareLabel +
      "</small><b>" +
      number(sum(tg.shares)) +
      "</b><small>" +
      t("Пик за день", "Peak views") +
      "</small><b>" +
      compact(Math.max(...tg.daily)) +
      "</b></div></div>"
    );
  };
  function extraFor(k: Platform) {
    return (
      '<div class="extraFact">' +
      extraFacts[k]
        .map(([name, value]) => "<div><small>" + name + "</small><b>" + value + "</b></div>")
        .join("") +
      "</div>"
    );
  }
  function extendedColumns() {
    const metrics: Column[] = ["13–17", "18–24", "25–34", "35–44", "45–54", "55+"].map((s, i) => [
      s,
      tt.age[i],
      yt.age[i],
    ]);
    metrics.push(
      [t("Женщины", "Women"), tt.women, yt.women],
      [t("Другое", "Other"), tt.other, yt.other]
    );
    return metrics;
  }
  function detailsTable(columns: Column[], kind: string) {
    const head =
      '<tr><th scope="col"><span class="sr-only">' +
      t("Сеть", "Platform") +
      "</span></th>" +
      columns.map(([label]) => '<th scope="col">' + label + "</th>").join("") +
      "</tr>";
    const rows = keys
      .slice(0, 2)
      .map(
        (k, i) =>
          '<tr><th scope="row">' +
          sourceLabel(k) +
          "</th>" +
          columns
            .map((metric) => '<td title="' + bases[i] + '">' + pct(metric[i + 1]) + "</td>")
            .join("") +
          "</tr>"
      )
      .join("");
    const caption =
      kind === "geo" ? t("Страны", "Countries") : t("Возраст и пол", "Age and gender");
    return (
      '<table class="breakdown ' +
      kind +
      '"><caption class="sr-only">' +
      caption +
      "</caption><thead>" +
      head +
      "</thead><tbody>" +
      rows +
      "</tbody></table>"
    );
  }

  function geography(): Column[] {
    return extraRegions.map((code) => [
      flag(code),
      (tt.geo as Record<string, Percent>)[code],
      yt.geo[code],
    ]);
  }
  function secondary() {
    return narrow
      ? ""
      : detailsTable(extendedColumns(), "demographic") + detailsTable(geography(), "geo");
  }

  return {
    range,
    overview: narrow ? mobile() : desktop(),
    expanded: secondary(),
    save: t("Сохранить в PDF", "Save as PDF"),
    contact: t("Связаться", "Contact"),
    open: t("Развернуть", "View more"),
    close: t("Свернуть", "View less"),
  };
}

function dayFormat(lang: Language) {
  return new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}
export function resetCharts() {
  document
    .querySelectorAll(".trend.hoverDay")
    .forEach((chart) => chart.classList.remove("hoverDay"));
}
function connectTrend(el: HTMLElement, lang: Language) {
  const dayFmt = dayFormat(lang);
  const key = el.dataset.key as Platform;
  const values = mediaStats[key].daily;
  const maximum = Math.max(1, ...values);
  let index = values.length - 1;
  function clear() {
    el.classList.remove("hoverDay");
  }
  function pick(i: number) {
    index = Math.max(0, Math.min(values.length - 1, i));
    const date = dayFmt.format(time(index)),
      value = values[index].toLocaleString(lang);
    el.setAttribute("aria-valuenow", String(index + 1));
    el.setAttribute("aria-valuetext", date + " · " + value);
    el.style.setProperty("--x", (index * 100) / (values.length - 1) + "%");
    el.style.setProperty("--y", ((52 - (47 * values[index]) / maximum) * 100) / 56 + "%");
    el.querySelector(".reading")!.innerHTML = "<span>" + date + "</span><b>" + value + "</b>";
    el.classList.toggle("afterMidpoint", index >= (values.length - 1) / 2);
    el.classList.add("hoverDay");
  }
  function read(event: PointerEvent) {
    const b = el.getBoundingClientRect();
    pick(Math.round(((event.clientX - b.left) / b.width) * (values.length - 1)));
  }
  el.onpointermove = (event) => {
    if (event.pointerType === "mouse" || event.buttons) read(event);
  };
  el.onpointerleave = (event) => {
    if (event.pointerType === "mouse") clear();
  };
  el.onpointerdown = (event) => {
    read(event);
    if (event.pointerType === "touch") el.setPointerCapture(event.pointerId);
  };
  el.onpointercancel = clear;
  el.onblur = clear;
  el.onfocus = () => {
    if (el.matches(":focus-visible")) pick(index);
  };
  el.onkeydown = (event) => {
    const steps: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index - 1,
      ArrowUp: index + 1,
      Home: 0,
      End: values.length - 1,
    };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    pick(steps[event.key]);
  };
}

export function setupMedia() {
  const extras = document.querySelector<HTMLDetailsElement>("#extras")!;
  const material = document.getElementById("comparison")!;
  const narrow = matchMedia("screen and (max-width:760px)");
  const download = document.querySelector<HTMLButtonElement>(".download")!;
  let previousOpen = false;
  let language: Language;
  let printing = false;
  function render(lang: Language) {
    language = lang;
    const report = mediaReport(lang, !printing && narrow.matches);
    material.innerHTML = report.overview;
    document.getElementById("expanded")!.innerHTML = report.expanded;
    material.querySelectorAll<HTMLElement>(".trend").forEach((el) => connectTrend(el, lang));
    download.setAttribute("aria-label", (download.title = report.save));
    document.querySelector(".get-in-touch")!.setAttribute("aria-label", report.contact);
    document.querySelector(".period")!.textContent = report.range;
    document.querySelector(".openLabel")!.textContent = report.open;
    document.querySelector(".closeLabel")!.textContent = report.close;
  }
  download.onclick = () => window.print();
  narrow.addEventListener("change", () => {
    if (language) render(language);
  });
  window.addEventListener("blur", resetCharts);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") resetCharts();
  });
  document.addEventListener("pointerdown", (event) => {
    const here = event.target instanceof Element ? event.target.closest(".trend") : null;
    material.querySelectorAll(".trend.hoverDay").forEach((el) => {
      if (el !== here) el.classList.remove("hoverDay");
    });
  });
  window.addEventListener("beforeprint", () => {
    if (!language || printing) return;
    printing = true;
    previousOpen = extras.open;
    render(language);
    extras.open = true;
  });
  window.addEventListener("afterprint", () => {
    if (!printing) return;
    printing = false;
    extras.open = previousOpen;
    render(language);
  });
  return render;
}
