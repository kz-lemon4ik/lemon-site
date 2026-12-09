import { test } from "node:test";
import assert from "node:assert/strict";
import { headOf, isReplayStart, readHead } from "../src/lib/osr.ts";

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
  return value === "" ? [0x00] : [0x0b, ...uleb(bytes.length), ...bytes];
};
const int = (value, size) => {
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  if (size === 2) view.setUint16(0, value, true);
  if (size === 4) view.setInt32(0, value, true);
  if (size === 8) view.setBigInt64(0, BigInt(value), true);
  return [...out];
};
const replay = ({ version = 20_250_101, player = "Tester", life = "0|1,4000|0.5,", frames = [1, 2, 3], framesLength, id = 4_973_600_436 } = {}) => {
  const head = [
    0,
    ...int(version, 4),
    ...text("a".repeat(32)),
    ...text(player),
    ...text("b".repeat(32)),
    ...int(500, 2), ...int(5, 2), ...int(1, 2), ...int(0, 2), ...int(0, 2), ...int(2, 2),
    ...int(1_234_567, 4),
    ...int(700, 2),
    0,
    ...int(72, 4),
    ...text(life),
    ...int(638_000_000_000_000_000, 8),
  ];
  const idBytes = version >= 20_140_721 ? int(id, 8) : version >= 20_121_008 ? int(id, 4) : [];
  const body = [...int(framesLength ?? frames.length, 4), ...frames, ...idBytes];
  return { head: new Uint8Array(head), whole: new Uint8Array([...head, ...body]), idBytes };
};

test("a replay head keeps the header and the score id and drops the frames", async () => {
  const { head, whole, idBytes } = replay();
  const read = await readHead(new Blob([whole]));
  assert.equal(read.player, "Tester");
  assert.equal(read.mode, 0);
  assert.deepEqual([...read.mini], [...head, 0, 0, 0, 0, ...idBytes]);
  assert.equal(headOf(whole).end, head.length);
});

test("older replays keep a shorter score id or none", async () => {
  const shorter = replay({ version: 20_130_101, id: 77 });
  assert.deepEqual([...(await readHead(new Blob([shorter.whole]))).mini.slice(-4)], [77, 0, 0, 0]);
  const none = replay({ version: 20_100_101 });
  assert.equal((await readHead(new Blob([none.whole]))).mini.length, none.head.length + 4);
});

test("a long life bar is read past the first block", async () => {
  const life = "0|1,".repeat(30_000);
  const { head, whole } = replay({ life });
  const read = await readHead(new Blob([whole]));
  assert.equal(read.mini.length, head.length + 12);
});

test("a broken frame length or a cut file leaves the score id out", async () => {
  const negative = replay({ framesLength: -5 });
  assert.equal((await readHead(new Blob([negative.whole]))).mini.length, negative.head.length + 4);
  const cut = replay();
  assert.equal((await readHead(new Blob([cut.whole.slice(0, cut.whole.length - 3)]))).mini.length, cut.head.length + 4);
});

test("a file that ends inside the header is refused", async () => {
  const { head } = replay();
  await assert.rejects(readHead(new Blob([head.slice(0, 20)])), RangeError);
});

test("a lazer replay keeps its lazer part after the score id", async () => {
  const { head, whole, idBytes } = replay({ version: 30_000_019, id: -1 });
  const part = [5, 0, 0, 0, 9, 8, 7, 6, 5];
  const read = await readHead(new Blob([whole, new Uint8Array(part)]));
  assert.deepEqual([...read.mini], [...head, 0, 0, 0, 0, ...idBytes, ...part]);
  await assert.rejects(readHead(new Blob([whole, new Uint8Array([5, 0, 0, 0, 9])])));
  await assert.rejects(readHead(new Blob([whole, new Uint8Array([255, 255, 255, 127])])));
  const first = replay({ version: 30_000_000 });
  assert.equal((await readHead(new Blob([first.whole]))).mini.length, first.head.length + 4 + 8);
});

test("a replay is told from other files by its first bytes", () => {
  const { whole } = replay();
  assert.equal(isReplayStart(whole.subarray(0, 7)), true);
  assert.equal(isReplayStart(replay({ version: 30_000_019 }).whole.subarray(0, 7)), true);
  assert.equal(isReplayStart(new TextEncoder().encode("osu file format v14")), false);
  assert.equal(isReplayStart(new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0])), false);
  assert.equal(isReplayStart(replay({ version: 1_000 }).whole.subarray(0, 7)), false);
  assert.equal(isReplayStart(whole.subarray(0, 5)), false);
});
