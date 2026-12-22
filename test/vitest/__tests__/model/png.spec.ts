import { describe, expect, it } from 'vitest';
import { ppiOf, withPpi } from '@/model/png';
import { crc32 } from '@/model/zip';

/** A minimal PNG: signature, IHDR, IEND. */
function png(): Uint8Array {
  const chunk = (type: string, data: number[]) => {
    const body = new Uint8Array([...type].map((c) => c.charCodeAt(0)).concat(data));
    const out = new Uint8Array(12 + data.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, data.length);
    out.set(body, 4);
    v.setUint32(8 + data.length, crc32(body));
    return out;
  };
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
    chunk('IEND', []),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const chunks = (b: Uint8Array) => {
  const v = new DataView(b.buffer);
  const out: { type: string; data: Uint8Array }[] = [];
  for (let i = 8; i < b.length;) {
    const len = v.getUint32(i);
    out.push({
      type: String.fromCharCode(...b.subarray(i + 4, i + 8)),
      data: b.subarray(i + 8, i + 8 + len),
    });
    i += 12 + len;
  }
  return out;
};

describe('PNG resolution', () => {
  it('puts one pHYs after IHDR with the pixels per metre', () => {
    const once = withPpi(png(), 100);
    const twice = withPpi(once, 254);
    const c = chunks(twice);
    expect(c.map((x) => x.type)).toEqual(['IHDR', 'pHYs', 'IEND']);
    const v = new DataView(c[1]!.data.buffer, c[1]!.data.byteOffset);
    expect(v.getUint32(0)).toBe(10000);
    expect(c[1]!.data[8]).toBe(1);
  });
  it('turns pixels per cm into per inch', () => {
    expect(ppiOf(10, 'cm')).toBeCloseTo(25.4);
    expect(ppiOf(10, 'in')).toBe(10);
  });
});
