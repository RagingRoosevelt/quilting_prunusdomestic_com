// FPP reference pictures (spec 056) for the canvas and the picture helpers: decoded once per image
// hash (from the device image store, or the asset's own data before it's stored), with a work image
// of up to 512 px for edges and colours. `fppPictureTick` bumps when one finishes loading.
import { shallowRef } from 'vue';
import { getImage } from '@/storage/images';
import { dataUriBytes } from '@/model/io';
import { keepOf, workImage, type Work } from '@/model/fpp/picture';
import type { Asset } from '@/model/schema/shared';

export const fppPictureTick = shallowRef(0);

interface Entry {
  bitmap?: ImageBitmap;
  work?: Work;
  /** Work images with a mask applied, by the mask's hash (the last few). */
  masked?: Map<string, Work>;
  failed?: boolean;
}
const cache = new Map<string, Entry>();
const WORK_MAX = 512;

async function load(asset: Asset, e: Entry) {
  try {
    let blob: Blob | null = null;
    const row = await getImage(asset.sha256);
    if (row) blob = new Blob([row.bytes], { type: row.type });
    else if (asset.data) blob = new Blob([dataUriBytes(asset.data)], { type: asset.type });
    if (!blob) throw new Error('missing');
    e.bitmap = await createImageBitmap(blob);
  } catch {
    e.failed = true;
  }
  fppPictureTick.value++;
}

/** The decoded picture, if loaded (starts loading it otherwise); `failed` when it can't be. */
export function pictureOf(asset: Asset): Entry {
  let e = cache.get(asset.sha256);
  if (!e) {
    e = {};
    cache.set(asset.sha256, e);
    void load(asset, e);
  }
  return e;
}

/**
 * The picture's work image (made on first use from the decoded picture), or undefined. With a
 * loaded `mask`, the hidden pixels have no color or edges (spec 056); an unloaded mask waits.
 */
export function workOf(asset: Asset, mask?: Asset): Work | undefined {
  const e = pictureOf(asset);
  if (!e.bitmap) return undefined;
  const mb = mask ? pictureOf(mask).bitmap : undefined;
  if (mask && !mb) return undefined;
  const hit = mask ? e.masked?.get(mask.sha256) : e.work;
  if (hit) return hit;
  const k = Math.min(1, WORK_MAX / Math.max(e.bitmap.width, e.bitmap.height));
  const W = Math.max(2, Math.round(e.bitmap.width * k)),
    H = Math.max(2, Math.round(e.bitmap.height * k));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.drawImage(e.bitmap, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  if (!mask || !mb) return (e.work = workImage(img));
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(mb, 0, 0, W, H);
  const w = workImage(img, undefined, keepOf(ctx.getImageData(0, 0, W, H)));
  e.masked ??= new Map();
  if (e.masked.size > 4) e.masked.clear();
  e.masked.set(mask.sha256, w);
  return w;
}

/** Draw `img` over the picture frame `f` (block units, in the current transform), turned `f.rot`
 *  degrees about its middle. */
export function drawFramed(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  f: { x: number; y: number; w: number; h: number; rot?: number },
) {
  if (!f.rot) return ctx.drawImage(img, f.x, f.y, f.w, f.h);
  ctx.save();
  ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
  ctx.rotate((f.rot * Math.PI) / 180);
  ctx.drawImage(img, -f.w / 2, -f.h / 2, f.w, f.h);
  ctx.restore();
}
