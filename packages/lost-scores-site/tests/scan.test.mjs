import assert from "node:assert/strict";
import test from "node:test";
import { providers, render } from "./render.mjs";

const replays = `
const uleb = (value) => {
  const out = [];
  do {
    const byte = value & 0x7f;
    value >>>= 7;
    out.push(value ? byte | 0x80 : byte);
  } while (value);
  return out;
};
const text = (value) => {
  const bytes = new TextEncoder().encode(value);
  return value === "" ? [0] : [0x0b, ...uleb(bytes.length), ...bytes];
};
const replay = (player, mode = 0) => new Uint8Array([
  mode, 0x55, 0x15, 0x35, 0x01,
  ...text("a".repeat(32)), ...text(player), ...text("b".repeat(32)),
  ...new Array(23).fill(1), ...text("0|1,"), ...new Array(8).fill(2),
  3, 0, 0, 0, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7, 8,
]);
const fileAt = (path, bytes) => {
  const file = new File([bytes], path.split("/").at(-1));
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
};
`;

test("only replays straight in the chosen folder or in Data/r are read", async () => {
  const kept = JSON.parse(
    await render(`${replays}
import { inReplayFolder } from "@/lib/browserScan";
export const html = JSON.stringify([
  "r/a.osr", "r/B.OSR", "r/notes.txt", "osu!/Data/r/c.osr", "osu!/Data/r/old/d.osr", "osu!/Replays/e.osr", "a.osr", "osu!/Songs/r/f.osr",
].map((path) => inReplayFolder(fileAt(path, new Uint8Array()))));`),
  );
  assert.deepEqual(kept, [true, true, false, true, false, false, true, false]);
});

test("the player's osu!standard replays are picked by any of their names, once each", async () => {
  const reading = JSON.parse(
    await render(`${replays}
import { readReplays } from "@/lib/browserScan";
export const html = (async () => {
  const files = [
    fileAt("r/1.osr", replay("Lemon")),
    fileAt("r/2.osr", replay("  lemon ")),
    fileAt("r/3.osr", replay("Old Name")),
    fileAt("r/4.osr", replay("Someone")),
    fileAt("r/5.osr", replay("Lemon", 3)),
    fileAt("r/6.osr", new Uint8Array([0, 1, 2])),
    fileAt("r/note.txt", replay("Lemon")),
    fileAt("osu!/Data/r/1.osr", replay("Lemon")),
  ];
  const steps = [];
  const read = await readReplays(files, ["lemon", "old name"], (done, total) => steps.push([done, total]));
  return JSON.stringify({ ...read, picked: read.picked.map(({ file, mini }) => [file.name, mini.length]), last: steps.at(-1) });
})();`),
  );
  assert.deepEqual(
    reading.picked.map(([name]) => name),
    ["1.osr", "2.osr", "3.osr"],
  );
  assert.ok(reading.picked.every(([, size]) => size > 80 && size < 140));
  assert.deepEqual([reading.replays, reading.others, reading.unreadable, reading.last], [6, 2, 1, [6, 6]]);
});

test("the upload packs each replay as its name and head, both with their lengths", async () => {
  const bytes = JSON.parse(
    await render(`
import { bundleOf } from "@/lib/browserScan";
export const html = (async () => {
  const blob = bundleOf([
    { file: new File([], "ä.osr"), mini: new Uint8Array([1, 2, 3]) },
    { file: new File([], "b.osr"), mini: new Uint8Array([9]) },
  ]);
  return JSON.stringify([...new Uint8Array(await blob.arrayBuffer())]);
})();`),
  );
  const name = [...new TextEncoder().encode("ä.osr")];
  assert.deepEqual(bytes, [name.length, 0, ...name, 3, 0, 0, 0, 1, 2, 3, 5, 0, ...new TextEncoder().encode("b.osr"), 1, 0, 0, 0, 9]);
});

test("a guest sees how the browser scan differs from the program and is asked to log in", async () => {
  const html = await render(`${providers}
import Scan from "@/pages/Scan";
export const html = pageAt("/scan", <Scan />);`);
  assert.match(html, /Scan in the browser/);
  assert.match(html, /How it differs from the program/);
  assert.match(html, /href="\/api\/auth\/web-login"/);
  assert.match(html.replace(/<wbr\/>/g, ""), /%localappdata%\\osu!\\Data\\r/);
  assert.match(html, /Data\\<wbr\/>r/);
  assert.match(html, /webkitdirectory=""/);
});

test("the header links to the browser scan", async () => {
  const html = await render(`${providers}
import Header from "@/components/Header";
export const html = page(<Header />);`);
  assert.match(html, /href="\/scan"[^>]*>Scan</);
});

test("a dropped folder is walked into Data and r only", async () => {
  const paths = JSON.parse(
    await render(`
import { filesOfEntries, inReplayFolder } from "@/lib/browserScan";
const file = (name) => ({ name, isFile: true, isDirectory: false, file: (done) => done(new File([""], name)) });
const folder = (name, inside) => ({
  name,
  isFile: false,
  isDirectory: true,
  createReader: () => {
    let given = false;
    return { readEntries: (done) => { done(given ? [] : inside); given = true; } };
  },
});
const osu = folder("osu!", [
  folder("Songs", [folder("1 Artist - Title", [file("map.osu"), file("x.osr")])]),
  folder("Data", [folder("r", [file("a.osr"), file("b.osr")]), folder("bt", [file("c.jpg")])]),
  file("osu!.db"),
]);
export const html = (async () => {
  const files = await filesOfEntries([osu, folder("r", [file("d.osr")])]);
  return JSON.stringify(files.map((item) => [item.webkitRelativePath, inReplayFolder(item)]));
})();`),
  );
  assert.deepEqual(paths, [
    ["osu!/Data/r/a.osr", true],
    ["osu!/Data/r/b.osr", true],
    ["osu!/osu!.db", false],
    ["r/d.osr", true],
  ]);
});
