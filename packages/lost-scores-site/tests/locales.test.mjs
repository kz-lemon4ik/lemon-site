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
