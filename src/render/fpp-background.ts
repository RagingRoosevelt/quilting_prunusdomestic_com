// Background removal for FPP reference pictures (spec 056): the U²-Net small model (u2netp, Apache
// 2.0, ONNX form from rembg, MIT) run in the browser with onnxruntime-web (MIT). Neither is in the
// offline pre-cache: both download the first time they're used and are then cached (quasar.config.ts,
// runtime caching), so it works offline after that.
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import mjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import type { InferenceSession } from 'onnxruntime-web';
import type * as Ort from 'onnxruntime-web/wasm';

/** The model's input size (pixels square). */
const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406],
  STD = [0.229, 0.224, 0.225];
const modelUrl = () => `${import.meta.env.BASE_URL}models/u2netp.onnx`;

let session: Promise<{ ort: typeof Ort; s: InferenceSession }> | null = null;
function load() {
  session ??= (async () => {
    const ort = await import('onnxruntime-web/wasm');
    // Pages has no cross-origin isolation, so one thread; the files come from the app itself.
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl };
    const s = await ort.InferenceSession.create(modelUrl(), { executionProviders: ['wasm'] });
    return { ort, s };
  })().catch((err: unknown) => {
    session = null; // try again next time (offline the first time, say)
    throw err;
  });
  return session;
}

/** How likely each pixel is the subject (0…1), at the model's size: the picture squashed to 320². */
async function subjectMask(bitmap: ImageBitmap): Promise<Float32Array> {
  const { ort, s } = await load();
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, SIZE, SIZE);
  const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
  // Planar RGB, each channel scaled by the picture's brightest value and normalized (as rembg does).
  let max = 1;
  for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i]!, px[i + 1]!, px[i + 2]!);
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++)
    for (let ch = 0; ch < 3; ch++)
      input[ch * SIZE * SIZE + i] = (px[i * 4 + ch]! / max - MEAN[ch]!) / STD[ch]!;
  const out = await s.run({
    [s.inputNames[0]!]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]),
  });
  const pred = out[s.outputNames[0]!]!.data as Float32Array;
  let lo = Infinity,
    hi = -Infinity;
  for (const v of pred) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const mask = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < mask.length; i++) mask[i] = hi > lo ? (pred[i]! - lo) / (hi - lo) : 1;
  return mask;
}

/**
 * The picture with its background made transparent: the model's mask, scaled up to the picture,
 * as its alpha. `cut` (0…1) sharpens the edge: mask values below it go fully clear.
 */
export async function removeBackground(bitmap: ImageBitmap, cut = 0.1): Promise<Blob> {
  const mask = await subjectMask(bitmap);
  const m = document.createElement('canvas');
  m.width = m.height = SIZE;
  const mctx = m.getContext('2d')!;
  const img = mctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < mask.length; i++) {
    const a = Math.max(0, Math.min(1, (mask[i]! - cut) / (1 - cut)));
    img.data[i * 4 + 3] = Math.round(a * 255);
  }
  mctx.putImageData(img, 0, 0);
  const c = document.createElement('canvas');
  c.width = bitmap.width;
  c.height = bitmap.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(m, 0, 0, c.width, c.height);
  // WebP keeps the transparency; Safari can't write WebP, so PNG there.
  const toBlob = (type: string, q?: number) =>
    new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  let blob = await toBlob('image/webp', 0.9);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/png');
  if (!blob) throw new Error('The picture couldn’t be kept.');
  return blob;
}
