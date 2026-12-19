import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import worker from "../public/_worker.js";

const origin = "https://lemon4ik.kz";
const assets = {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    return new Response(pathname + search);
  },
};

function request(path, language = "en-US", extra = {}) {
  const request = new Request(origin + path, { headers: { "Accept-Language": language } });
  return worker.fetch(request, { ASSETS: assets, ...extra });
}

test("language selection keeps the requested URL and uses the matching localized file", async () => {
  for (const route of ["/", "/media", "/projects", "/links", "/cv"]) {
    for (const lang of ["en", "ru"]) {
      const expected = (lang === "ru" ? "/ru" : "") + route;
      const response = await request(route + "?lang=" + lang, lang === "en" ? "ru-KZ" : "en-US");
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-language"), lang);
      assert.equal(await response.text(), expected);
      const automatic = await request(route, lang);
      assert.match(automatic.headers.get("vary"), /Accept-Language/);
      assert.equal(await automatic.text(), expected);
    }
  }
});

test("old links keep their query, missing pages reach the normal asset handler", async () => {
  for (const [from, to] of [
    ["/about", "/links"],
    ["/blog", "/media"],
    ["/media/", "/media"],
  ]) {
    const r = await request(from + "?lang=ru&ref=example");
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), origin + to + "?lang=ru&ref=example");
  }
  assert.equal(await (await request("/unknown")).text(), "/unknown");
});

test("CV stays on the contact page until a valid public destination is supplied", async () => {
  for (const CV_URL of ["", "not a URL", "http://example.org/cv.pdf", origin + "/cv"]) {
    const r = await request("/cv", "en", { CV_URL });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
  const CV_URL = "https://example.org/cv.pdf";
  const r = await request("/cv", "ru", { CV_URL });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), CV_URL);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("every page has its own metadata and visible content before JavaScript", async () => {
  for (const lang of ["ru", "en"]) {
    for (const name of ["index", "links", "projects", "media"]) {
      const file = (lang === "ru" ? "ru/" : "") + name + ".html";
      const html = await readFile(new URL("../dist/" + file, import.meta.url), "utf8");
      const canonical = origin + "/" + (name === "index" ? "" : name) + "?lang=" + lang;
      const image = name === "media" ? "/og-media-" + lang + ".jpg" : "/og.jpg";
      assert.ok(html.includes('<html lang="' + lang + '"'));
      assert.ok(html.includes('property="og:url" content="' + canonical + '"'));
      assert.ok(html.includes('rel="canonical" href="' + canonical + '"'));
      assert.ok(html.includes('property="og:image" content="' + origin + image + '"'));
      assert.doesNotMatch(html, /noindex|localhost|127\.0\.0\.1/);
      const panels = [...html.matchAll(/<main [^>]+>/g)].filter(([tag]) => !tag.includes("hidden"));
      assert.equal(panels.length, 1);
      assert.ok(panels[0][0].includes('id="pane-' + name + '"'));
      if (name === "media") {
        assert.equal(html.match(/class="network"/g)?.length, 3);
        assert.equal(html.match(/class="country"/g)?.length, 12);
      }
    }
  }
});

test("404 uses an independent panel", async () => {
  const html = await readFile(new URL("../dist/404.html", import.meta.url), "utf8");
  assert.match(html, /id="pane-lost" class="lost-note/);
  assert.doesNotMatch(html, /id="pane-index"/);
});

test("the localized home panel only includes an English slogan", async () => {
  for (const [file, text] of [
    ["index.html", "We don't speak about DeepSeek here"],
    ["ru/index.html", ""],
  ]) {
    const html = await readFile(new URL("../dist/" + file, import.meta.url), "utf8");
    const slogan = html.match(/<p class="slogan"[^>]*>([^<]*)<\/p>/);
    assert.equal(slogan?.[1], text);
  }
});

test("CV remains available as a profile link in both languages", async () => {
  for (const lang of ["en", "ru"]) {
    const file = (lang === "ru" ? "ru/" : "") + "links.html";
    const html = await readFile(new URL("../dist/" + file, import.meta.url), "utf8");
    const profiles = html.match(/<ul class="destinations profiles">([\s\S]*?)<\/ul>/);
    assert.ok(profiles?.[1].includes('href="/cv?lang=' + lang + '"'));
    assert.equal((html.match(/class="link cv"/g) ?? []).length, 1);
  }
});

test("the wordmark retains its accessible label and five letter outlines", async () => {
  for (const file of ["index.html", "ru/index.html"]) {
    const html = await readFile(new URL("../dist/" + file, import.meta.url), "utf8");
    const button = html.match(/<button class="name"[^>]*>([\s\S]*?)<\/button>/)?.[1];
    assert.ok(button);
    assert.match(button, /class="sr-only"[^>]*>Lemon<\/span>/);
    assert.match(button, /<svg class="wordmark" aria-hidden="true"/);
    assert.equal(button.match(/<path /g)?.length, 5);
  }
});

test("profile names keep their own language in both locales", async () => {
  for (const file of ["links.html", "ru/links.html"]) {
    const html = await readFile(new URL("../dist/" + file, import.meta.url), "utf8");
    const channels = html.match(/<ul class="destinations channels">([\s\S]*?)<\/ul>/)?.[1];
    for (const name of ["YouTube", "TikTok", "Telegram"]) {
      assert.ok(channels?.includes('<span lang="en" translate="no">' + name + "</span>"));
    }
  }
});
