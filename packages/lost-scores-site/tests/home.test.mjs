import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { providers, render } from "./render.mjs";

const textOf = (html) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

const parts = (start, soon) =>
  render(`${providers}
import Parts from "@/components/Parts";
export const html = page(<Parts start="${start}" soon={new Set(${JSON.stringify(soon)})} />);`);

const tabsOf = (html) => [...html.matchAll(/role="tab"[^>]*>(.*?)<\/button>/gs)].map((found) => textOf(found[1]).trim());

test("the parts of the program stand as their tiles do in the window, and what is not out yet says soon", async () => {
  assert.deepEqual(tabsOf(await parts("milestones", ["unranked", "maps"])), ["Milestones", "Unranked PP soon", "Lost scores", "Restore maps soon"]);
  assert.deepEqual(tabsOf(await parts("milestones", ["maps"])), ["Milestones", "Unranked PP", "Lost scores", "Restore maps soon"]);
  assert.deepEqual(tabsOf(await parts("milestones", [])), ["Milestones", "Unranked PP", "Lost scores", "Restore maps"]);
});

test("a part shows its own window and says what it is", async () => {
  const milestones = await parts("milestones", ["unranked", "maps"]);
  assert.match(milestones, /src="\/images\/window-milestones\.webp"/);
  assert.match(milestones, /srcSet="\/images\/window-milestones\.webp 1480w, \/images\/window-milestones-2x\.webp 2960w"/i);
  assert.match(textOf(milestones), /rework/);
  assert.match(milestones, /<source media="\(max-width: 639px\)" srcSet="\/images\/window-milestones-phone\.webp"/i);
  const lost = await parts("lost", ["unranked", "maps"]);
  assert.match(lost, /window-lost\.webp/);
  assert.doesNotMatch(lost, /src="\/images\/window-milestones\.webp"/);
});

test("a part that is not out yet says what it will be and has no window", async () => {
  for (const [part, word] of [
    ["unranked", /Loved.* unranked/],
    ["maps", /no longer have/],
  ]) {
    const html = await parts(part, ["unranked", "maps"]);
    assert.match(textOf(html), word);
    assert.doesNotMatch(html, /<img/);
    assert.match(html, new RegExp(`data-soon="${part}"`));
  }
  assert.match(await parts("unranked", ["maps"]), /window-unranked\.webp/);
});

const home = () =>
  render(`${providers}
import Home from "@/pages/Home";
export const html = page(<Home />);`);

test("the home page keeps its line, names the program and says what it does", async () => {
  const text = textOf(await home());
  assert.match(text, /osu!Scans/);
  assert.match(text, /Stats and history from your osu!stable and osu!lazer replays\./);
  assert.match(text, /reworks?/);
  assert.match(text, /milestones?/i);
  assert.ok(text.indexOf("What it finds") < text.indexOf("How it works"));
});

test("every window the home page can show is there in both themes and both sizes", async () => {
  const { SOON } = { SOON: new Set(JSON.parse(await render(`import { SOON } from "@/lib/soon";\nexport const html = JSON.stringify([...SOON]);`))) };
  for (const part of ["milestones", "unranked", "lost", "maps"]) {
    if (!SOON.has(part)) {
      for (const look of ["", "-2x", "-phone", "-light", "-light-2x", "-light-phone"]) {
        assert.ok(existsSync(new URL(`../public/images/window-${part}${look}.webp`, import.meta.url)), `window-${part}${look}`);
      }
    }
  }
});

test("the page a link preview reads says the same", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const home = readFileSync(new URL("../src/lib/title.ts", import.meta.url), "utf8").match(/HOME_TITLE = "([^"]+)"/)[1];
  assert.ok(home.startsWith("osu!Scans: "), home);
  assert.ok(html.includes(`<title>${home}</title>`));
  assert.match(html, /name="description"\s+content="(?=[^"]*rework)(?=[^"]*osu!stable)(?=[^"]*browser)[^"]*"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/osu\.scans\.moe\/" \/>/);
  assert.match(html, /property="og:description" content="Stats and history from your osu!stable and osu!lazer replays\."/);
  assert.match(html, /property="og:url" content="https:\/\/osu\.scans\.moe\/"/);
});

test("a page served in place of a missing file is not kept for long", () => {
  const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
  const rule = headers.split(/\n(?=\/)/).find((part) => part.startsWith("/assets/*"));
  const age = Number(/max-age=(\d+)/.exec(rule)?.[1]);
  assert.ok(age > 0 && age <= 3600, rule);
  assert.doesNotMatch(rule, /immutable/);
  assert.match(headers, /img-src 'self' data: https:\/\/a\.ppy\.sh https:\/\/assets\.ppy\.sh https:\/\/replays\.scans\.moe;/);
});

test("the policy and the terms carry the same day in every language that has them", () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../src/locales/${name}.json`, import.meta.url), "utf8"));
  const [en, ru] = [read("en"), read("ru")];
  assert.equal(en.privacy.subtitle, "Updated 4 December 2026");
  assert.equal(en.terms.subtitle, en.privacy.subtitle);
  assert.match(ru.privacy.subtitle, /4 декабря 2026/);
  assert.equal(ru.terms.subtitle, ru.privacy.subtitle);
});

test("the Discord link is our own address that forwards to the invite", () => {
  const redirects = readFileSync(new URL("../public/_redirects", import.meta.url), "utf8");
  assert.match(redirects, /^\/discord https:\/\/discord\.gg\/\S+ 302$/m);
});

test("the map of the site and the robots name the new address", () => {
  const map = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  const pages = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map((found) => found[1]);
  assert.deepEqual(pages, ["", "scan", "download", "rankings", "faq", "privacy", "terms"].map((page) => `https://osu.scans.moe/${page}`));
  assert.match(readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8"), /Sitemap: https:\/\/osu\.scans\.moe\/sitemap\.xml/);
  const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
  assert.doesNotMatch(robots, /^Disallow: \/api\/$/m);
  assert.match(robots, /^Disallow: \/api\/user\/$/m);
  assert.match(robots, /^Disallow: \/dl\/$/m);
});

test("the old pages of the site answer with a real redirect, not only one in the browser", () => {
  const redirects = readFileSync(new URL("../public/_redirects", import.meta.url), "utf8");
  for (const [from, to] of [["/downloads", "/download"], ["/installation", "/download"], ["/about-program", "/"], ["/how-it-works", "/"], ["/feedback", "/faq"]]) {
    assert.match(redirects, new RegExp(`^${from} ${to} 301$`, "m"), from);
  }
});
