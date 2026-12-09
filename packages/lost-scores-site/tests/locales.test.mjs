import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (name) => JSON.parse(readFileSync(new URL(`../src/locales/${name}.json`, import.meta.url), "utf8"));

const PLURAL = /_(zero|one|two|few|many|other)$/;

function flat(value, path = "", out = new Map()) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => flat(item, `${path}[${index}]`, out));
  } else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      flat(item, path ? `${path}.${key}` : key, out);
    }
  } else {
    out.set(path, String(value));
  }
  return out;
}

const marks = (text) => [...text.matchAll(/\{\{\w+\}\}|<\/?\w+\/?>/g)].map((found) => found[0]).sort();

const en = flat(read("en"));

for (const name of ["ru", "it", "kk"]) {
  test(`${name} has every text of the site a player can see`, () => {
    const other = flat(read(name));
    const bases = new Set([...other.keys()].map((key) => key.replace(PLURAL, "")));
    const missing = [...en.keys()].filter((key) => {
      if (name !== "ru" && /^(admin|privacy|terms)\./.test(key)) {
        return false;
      }
      return !(other.has(key) || (PLURAL.test(key) && bases.has(key.replace(PLURAL, ""))));
    });
    assert.deepEqual(missing, []);
  });

  test(`${name} keeps the placeholders and tags of the English texts`, () => {
    const other = flat(read(name));
    const wrong = [...other].filter(([key, text]) => {
      if (key.startsWith("format.ago.")) {
        return false;
      }
      const source = en.get(key) ?? en.get(key.replace(PLURAL, "_other"));
      return source === undefined || marks(source).join() !== marks(text).join();
    });
    assert.deepEqual(
      wrong.map(([key]) => key),
      [],
    );
  });
}

test("in Russian a play is a скор, and only the game itself is an игра", () => {
  const game = new Set(["faq.items.safe", "faq.items.replay"]);
  const items = read("ru").faq.items;
  const wrong = [...flat({ ...read("ru"), faq: { ...read("ru").faq, items: Object.fromEntries(items.map((item) => [item.id, item.answer.join(" ")])) } })]
    .filter(([key]) => !/^(admin|privacy|terms)\./.test(key) && !game.has(key))
    .filter(([, text]) => /(^|[^а-яё])игр(а|ы|у|е|ой|ам|ами|ах)?($|[^а-яё])/i.test(text));
  assert.deepEqual(wrong.map(([key, text]) => `${key}: ${text}`), []);
});

test("the way to the first scan names both clients it reads", () => {
  for (const name of ["en", "ru", "it", "kk"]) {
    const need = read(name).download.need.join(" ");
    assert.match(need, /osu!stable/, name);
    assert.match(need, /osu!lazer/, name);
  }
});
