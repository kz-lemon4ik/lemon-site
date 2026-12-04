const LONG_ID_VERSION = 20_140_721;
const INT_ID_VERSION = 20_121_008;
const HEAD_READ = 8 * 1024;

export interface ReplayHead {
  player: string;
  mode: number;
  mini: Uint8Array;
}

class Cursor {
  at = 0;
  readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  need(count: number): number {
    if (this.at + count > this.bytes.length) {
      throw new RangeError("truncated");
    }
    const start = this.at;
    this.at += count;
    return start;
  }

  u8(): number {
    return this.bytes[this.need(1)];
  }

  i32(): number {
    const start = this.need(4);
    return new DataView(this.bytes.buffer, this.bytes.byteOffset + start, 4).getInt32(0, true);
  }

  string(): string {
    const marker = this.u8();
    if (marker === 0x00) {
      return "";
    }
    if (marker !== 0x0b) {
      throw new RangeError("not a string");
    }
    let length = 0;
    for (let shift = 0; ; shift += 7) {
      if (shift > 28) {
        throw new RangeError("string too long");
      }
      const byte = this.u8();
      length |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) {
        break;
      }
    }
    const start = this.need(length);
    return new TextDecoder().decode(this.bytes.subarray(start, start + length));
  }
}

export function headOf(start: Uint8Array): { player: string; mode: number; version: number; end: number } {
  const cursor = new Cursor(start);
  const mode = cursor.u8();
  const version = cursor.i32();
  cursor.string();
  const player = cursor.string();
  cursor.string();
  cursor.need(23);
  cursor.string();
  cursor.need(8);
  return { player, mode, version, end: cursor.at };
}

export function idLength(version: number): number {
  return version >= LONG_ID_VERSION ? 8 : version >= INT_ID_VERSION ? 4 : 0;
}

export function miniOf(head: Uint8Array, id: Uint8Array): Uint8Array {
  const mini = new Uint8Array(head.length + 4 + id.length);
  mini.set(head, 0);
  new DataView(mini.buffer).setInt32(head.length, 0, true);
  mini.set(id, head.length + 4);
  return mini;
}

export async function readHead(file: Blob): Promise<ReplayHead> {
  let size = Math.min(file.size, HEAD_READ);
  for (;;) {
    const start = new Uint8Array(await file.slice(0, size).arrayBuffer());
    try {
      const { player, mode, version, end } = headOf(start);
      const framesAt = end;
      const framesBytes = new Uint8Array(await file.slice(framesAt, framesAt + 4).arrayBuffer());
      if (framesBytes.length < 4) {
        throw new RangeError("truncated");
      }
      const frames = new DataView(framesBytes.buffer).getInt32(0, true);
      const wanted = idLength(version);
      const idAt = framesAt + 4 + frames;
      const id = frames >= 0 && wanted > 0 ? new Uint8Array(await file.slice(idAt, idAt + wanted).arrayBuffer()) : new Uint8Array();
      return { player, mode, mini: miniOf(start.subarray(0, end), id.length === wanted ? id : new Uint8Array()) };
    } catch (error) {
      if (error instanceof RangeError && size < file.size) {
        size = Math.min(file.size, size * 4);
        continue;
      }
      throw error;
    }
  }
}
