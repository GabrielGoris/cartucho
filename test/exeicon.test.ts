import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { centerOnSquare, exeHasIcon, pngToIco } from '../src/main/exeicon';

const fakeExe = (types: number[]) => {
  const b = Buffer.alloc(0x400);
  b.write('MZ', 0, 'latin1');
  b.writeUInt32LE(0x40, 0x3c);
  b.write('PE\0\0', 0x40, 'latin1');
  b.writeUInt16LE(1, 0x40 + 6);
  b.writeUInt16LE(240, 0x40 + 20);
  const opt = 0x40 + 24;
  b.writeUInt16LE(0x20b, opt);
  b.writeUInt32LE(16, opt + 108);
  b.writeUInt32LE(0x1000, opt + 112 + 16);
  b.writeUInt32LE(0x100, opt + 112 + 20);
  const sec = opt + 240;
  b.write('.rsrc', sec, 'latin1');
  b.writeUInt32LE(0x200, sec + 8);
  b.writeUInt32LE(0x1000, sec + 12);
  b.writeUInt32LE(0x200, sec + 16);
  b.writeUInt32LE(0x200, sec + 20);
  b.writeUInt16LE(types.length, 0x200 + 14);
  types.forEach((t, i) => b.writeUInt32LE(t, 0x200 + 16 + i * 8));
  const f = join(mkdtempSync(join(tmpdir(), 'cartucho-exe-')), 'game.exe');
  writeFileSync(f, b);
  return f;
};

describe('ícone do atalho', () => {
  it('sabe se o .exe tem ícone próprio', () => {
    expect(exeHasIcon(fakeExe([3, 14, 16]))).toBe(true);
    expect(exeHasIcon(fakeExe([16, 24]))).toBe(false);
    const f = join(mkdtempSync(join(tmpdir(), 'cartucho-exe-')), 'x.exe');
    writeFileSync(f, 'não é um exe');
    expect(exeHasIcon(f)).toBe(false);
    expect(exeHasIcon(join(tmpdir(), 'nao-existe.exe'))).toBe(false);
  });

  it('monta o .ico com a imagem centralizada num quadrado', () => {
    const ico = pngToIco(Buffer.from([1, 2, 3]));
    expect([...ico.subarray(0, 6)]).toEqual([0, 0, 1, 0, 1, 0]);
    expect(ico.readUInt32LE(14)).toBe(3);
    expect(ico.readUInt32LE(18)).toBe(22);
    const sq = centerOnSquare(Buffer.alloc(2 * 4 * 4, 255), 2, 4, 4);
    expect([...sq.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    expect([...sq.subarray(4, 12)]).toEqual([255, 255, 255, 255, 255, 255, 255, 255]);
  });
});
