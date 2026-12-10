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

test("a stable folder and a lazer folder read one after the other go out as one scan, each replay once", async () => {
  const joined = JSON.parse(
    await render(`${replays}
import { joinedReadings, readReplays } from "@/lib/browserScan";
export const html = (async () => {
  const stable = await readReplays([fileAt("r/1.osr", replay("Lemon")), fileAt("r/2.osr", replay("Someone"))], ["lemon"], () => {});
  const lazer = await readReplays([fileAt("r/3.osr", replay("Lemon")), fileAt("r/1.osr", replay("Lemon"))], ["lemon"], () => {});
  const both = joinedReadings(stable, lazer);
  return JSON.stringify({ picked: both.picked.map(({ file }) => file.name), replays: both.replays, others: both.others });
})();`),
  );
  assert.deepEqual(joined.picked, ["1.osr", "3.osr"]);
  assert.deepEqual([joined.replays, joined.others], [4, 1]);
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

test("a lazer folder gives its replays from files/ under their hash names and skips everything else", async () => {
  const reading = JSON.parse(
    await render(`${replays}
import { lazerHash, readReplays, uploadName } from "@/lib/browserScan";
const lazer = (player) => {
  const whole = replay(player);
  const bytes = new Uint8Array(whole);
  new DataView(bytes.buffer).setInt32(1, 30_000_019, true);
  return new Uint8Array([...bytes, 3, 0, 0, 0, 7, 7, 7]);
};
export const html = (async () => {
  const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64), d = "d".repeat(64);
  const files = [
    fileAt(\`osu/files/a/aa/\${a}\`, lazer("Lemon")),
    fileAt(\`osu/files/b/bb/\${b}\`, new TextEncoder().encode("osu file format v14")),
    fileAt(\`osu/files/c/cc/\${c}\`, new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0])),
    fileAt(\`osu/files/d/dd/\${d}\`, replay("Someone")),
    fileAt(\`osu/files/e/ee/\${a}\`, lazer("Lemon")),
    fileAt("osu/files/x.osr", replay("Lemon")),
  ];
  const read = await readReplays(files, ["lemon"], () => {});
  return JSON.stringify({
    hashes: files.map((file) => lazerHash(file) !== null),
    picked: read.picked.map(({ file, mini }) => [uploadName(file), [...mini.slice(-7)]]),
    counts: [read.replays, read.others, read.unreadable],
  });
})();`),
  );
  assert.deepEqual(reading.hashes, [true, true, true, true, false, false]);
  assert.deepEqual(reading.picked, [[`${"a".repeat(64)}.osr`, [3, 0, 0, 0, 7, 7, 7]]]);
  assert.deepEqual(reading.counts, [2, 1, 0]);
});

test("a dropped lazer folder is walked into files and its hash folders only", async () => {
  const paths = JSON.parse(
    await render(`
import { filesOfEntries } from "@/lib/browserScan";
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
const hash = "ab" + "0".repeat(62);
const osu = folder("osu", [
  folder("files", [folder("a", [folder("ab", [file(hash)]), folder("cd", [file("x")])]), folder("zz", [file("y")])]),
  folder("screenshots", [file("s.png")]),
  folder("rulesets", [folder("a", [folder("ab", [file("z")])])]),
  file("client.realm"),
]);
export const html = (async () => JSON.stringify((await filesOfEntries([osu])).map((item) => item.webkitRelativePath)))();`),
  );
  assert.deepEqual(paths, [`osu/files/a/ab/${"ab" + "0".repeat(62)}`, "osu/client.realm"]);
});

