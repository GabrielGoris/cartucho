import { closeSync, openSync, readSync } from 'node:fs';

function readAt(fd: number, pos: number, len: number) {
  const b = Buffer.alloc(len);
  const n = readSync(fd, b, 0, len, pos);
  return n === len ? b : null;
}

export function exeHasIcon(file: string): boolean {
  let fd: number | null = null;
  try {
    fd = openSync(file, 'r');
    const mz = readAt(fd, 0, 64);
    if (!mz || mz.toString('latin1', 0, 2) !== 'MZ') return false;
    const pe = mz.readUInt32LE(0x3c);
    const head = readAt(fd, pe, 24);
    if (!head || head.toString('latin1', 0, 4) !== 'PE\0\0') return false;
    const sections = head.readUInt16LE(6), optSize = head.readUInt16LE(20), opt = pe + 24;
    const optHead = readAt(fd, opt, optSize);
    if (!optHead || optSize < 96) return false;
    const plus = optHead.readUInt16LE(0) === 0x20b, dirs = plus ? 112 : 96;
    if (optHead.readUInt32LE(dirs - 4) < 3 || optSize < dirs + 24) return false;
    const rva = optHead.readUInt32LE(dirs + 16);
    if (!rva) return false;
    const table = readAt(fd, opt + optSize, sections * 40);
    if (!table) return false;
    let at = -1;
    for (let i = 0; i < sections; i++) {
      const s = i * 40, va = table.readUInt32LE(s + 12), size = Math.max(table.readUInt32LE(s + 8), table.readUInt32LE(s + 16));
      if (rva >= va && rva < va + size) { at = table.readUInt32LE(s + 20) + (rva - va); break; }
    }
    if (at < 0) return false;
    const root = readAt(fd, at, 16);
    if (!root) return false;
    const named = root.readUInt16LE(12), ids = root.readUInt16LE(14);
    const list = readAt(fd, at + 16, (named + ids) * 8);
    if (!list) return false;
    for (let i = named; i < named + ids; i++) if (list.readUInt32LE(i * 8) === 14) return true;
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) try { closeSync(fd); } catch { }
  }
}

export function pngToIco(png: Buffer, size = 256): Buffer {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
  head.writeUInt8(size >= 256 ? 0 : size, 6); head.writeUInt8(size >= 256 ? 0 : size, 7);
  head.writeUInt8(0, 8); head.writeUInt8(0, 9); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

export function centerOnSquare(bitmap: Buffer, w: number, h: number, size: number): Buffer {
  const out = Buffer.alloc(size * size * 4);
  const x0 = Math.floor((size - w) / 2), y0 = Math.floor((size - h) / 2);
  for (let y = 0; y < h; y++) {
    const ty = y + y0;
    if (ty < 0 || ty >= size) continue;
    const from = Math.max(0, -x0), to = Math.min(w, size - x0);
    if (to > from) bitmap.copy(out, (ty * size + x0 + from) * 4, (y * w + from) * 4, (y * w + to) * 4);
  }
  return out;
}
