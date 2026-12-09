// FPP reference picture masks (spec 056): an image whose alpha says what of the picture to keep
// (opaque = keep, clear = background), stretched over the picture. Background removal makes one;
// the Keep and Remove brushes paint on it.
import { putImage } from '@/storage/images';
import type { Asset } from '@/model/schema/shared';

/** A mask canvas of w × h: from `from` (stretched), or all kept. */
export function maskCanvas(w: number, h: number, from?: CanvasImageSource): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (from) ctx.drawImage(from, 0, 0, w, h);
  else {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
  }
  return c;
}

/** Paint on a mask: a round brush from a to b (mask pixels), keeping or removing. */
export function brush(
  c: HTMLCanvasElement,
  a: [number, number],
  b: [number, number],
  size: number,
  keep: boolean,
) {
  const ctx = c.getContext('2d')!;
  ctx.save();
  ctx.globalCompositeOperation = keep ? 'source-over' : 'destination-out';
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0] + 0.01, b[1]);
  ctx.stroke();
  ctx.restore();
}

/** Store a mask canvas (PNG keeps its alpha); its asset. */
export async function storeMask(c: HTMLCanvasElement): Promise<Asset> {
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('The mask couldn’t be kept.');
  const meta = { type: 'image/png', width: c.width, height: c.height };
  const sha256 = await putImage(new Uint8Array(await blob.arrayBuffer()), meta);
  return { sha256, ...meta };
}

const composed = new Map<string, HTMLCanvasElement>();
/**
 * The picture with its mask applied (the background see-through). Cached by `key` (picture and
 * mask hashes); no key: made fresh (while painting).
 */
export function applyMask(
  pic: ImageBitmap,
  mask: CanvasImageSource,
  key?: string,
): HTMLCanvasElement {
  const hit = key ? composed.get(key) : undefined;
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = pic.width;
  c.height = pic.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(pic, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mask, 0, 0, c.width, c.height);
  if (key) {
    if (composed.size > 8) composed.clear();
    composed.set(key, c);
  }
  return c;
}

const overlays = new Map<string, HTMLCanvasElement>();
/**
 * While painting the mask: `color` where the picture is hidden, clear where it's kept (to draw over
 * the whole picture). Cached by `key`; no key: made fresh (while painting).
 */
export function hiddenOverlay(
  mask: CanvasImageSource,
  w: number,
  h: number,
  color: string,
  key?: string,
): HTMLCanvasElement {
  const k = key && `${key}:${color}`;
  const hit = k ? overlays.get(k) : undefined;
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  // Kept parts (opaque in the mask) cut out of the color.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(mask, 0, 0, w, h);
  if (k) {
    if (overlays.size > 8) overlays.clear();
    overlays.set(k, c);
  }
  return c;
}
