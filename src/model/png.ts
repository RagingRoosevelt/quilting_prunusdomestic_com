// A PNG's print resolution (its pHYs chunk), so a saved picture opens at true size (owner,
// 2026-12-18: a quilt or block image's PPI follows its real size).
import { crc32 } from './zip';

/** `png` with a pHYs chunk (pixels per metre) right after its header, any old one dropped. */
export function withPpi(png: Uint8Array, ppi: number): Uint8Array<ArrayBuffer> {
  const ppm = Math.max(1, Math.round(ppi / 0.0254));
  const body = new Uint8Array(13);
  const dv = new DataView(body.buffer);
  body.set([0x70, 0x48, 0x59, 0x73]); // "pHYs"
  dv.setUint32(4, ppm);
  dv.setUint32(8, ppm);
  body[12] = 1; // metres
  const chunk = new Uint8Array(4 + 13 + 4);
  const cv = new DataView(chunk.buffer);
  cv.setUint32(0, 9);
  chunk.set(body, 4);
  cv.setUint32(17, crc32(body));
  // Signature (8) + IHDR (4 + 4 + 13 + 4); then the other chunks, minus any pHYs.
  const head = 8 + 25;
  const rest: Uint8Array[] = [];
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let i = head; i + 8 <= png.length;) {
    const len = view.getUint32(i);
    const type = String.fromCharCode(...png.subarray(i + 4, i + 8));
    const end = i + 12 + len;
    if (type !== 'pHYs') rest.push(png.subarray(i, end));
    i = end;
  }
  const out = new Uint8Array(head + chunk.length + rest.reduce((n, r) => n + r.length, 0));
  out.set(png.subarray(0, head));
  out.set(chunk, head);
  let at = head + chunk.length;
  for (const r of rest) {
    out.set(r, at);
    at += r.length;
  }
  return out;
}

/** Pixels per inch for `perUnit` pixels per project unit. */
export const ppiOf = (perUnit: number, units: 'in' | 'cm') =>
  units === 'in' ? perUnit : perUnit * 2.54;
