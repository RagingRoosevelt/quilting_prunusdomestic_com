// "Save image" for quilts and blocks: a PNG at a good size, drawn once fabric images have loaded.
import { shownName } from '@/model/colorways';
import type { Block } from '@/model/schema/block';
import type { Color } from '@/model/schema/palette';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';
import { exportFile } from '@/storage/files';
import { generateFor } from '@/model/layout/slots';
import { placeTarget } from '@/model/targets';
import { withPpi, ppiOf } from '@/model/png';
import { boundsWithTarget, drawQuilt, fitView } from './draw';
import { bitmap, imageStatus } from './fabric-images';
import { blockThumbnail, quiltThumbnail } from './thumbnail';

/** Start loading the project's fabric images, and wait (up to 5 s) until they're in. */
async function fabricsReady(doc: RrqDoc) {
  for (const f of doc.project.palette.fabrics) bitmap(f);
  for (let t = 0; t < 50 && imageStatus.value.loading > 0; t++)
    await new Promise((r) => setTimeout(r, 100));
}

/** The PNG's bytes, its resolution set so it prints at true size: `perUnit` pixels a project unit. */
const pngBytes = async (dataUrl: string, perUnit: number, units: 'in' | 'cm') =>
  withPpi(new Uint8Array(await (await fetch(dataUrl)).arrayBuffer()), ppiOf(perUnit, units));

/** `withTarget`: include the reference overlay when it's switched on, and `outlines`: seam lines
 *  (both the editor's Details tab, as the editor shows them; the project's quilt list leaves them out). */
export async function saveQuiltImage(
  doc: RrqDoc,
  quilt: Quilt,
  withTarget = false,
  outlines = false,
) {
  await fabricsReady(doc);
  // A fresh object, so the thumbnail cache draws it anew (with the images now loaded).
  const url = quiltThumbnail(doc, { ...quilt }, 2048, false, withTarget, false, outlines);
  // As the thumbnail fits it: the quilt's real size (with its overlay) across 2048 px, less margins.
  const g = generateFor(quilt);
  const bounds = withTarget ? boundsWithTarget(quilt, g.bounds, g.anchor) : g.bounds;
  const perUnit = fitView(bounds, 2048, 2048, 6).scale;
  await exportFile(quiltImageName(quilt), await pngBytes(url, perUnit, doc.units), 'png');
}

/**
 * The quilt as it shows inside its overlay (owner, 2026-12-18): the design clipped to the overlay's
 * outline, transparent outside it, the picture the overlay's size.
 */
export async function saveQuiltOverlayImage(doc: RrqDoc, quilt: Quilt) {
  if (!quilt.target) return;
  await fabricsReady(doc);
  const g = generateFor(quilt);
  const t = placeTarget(quilt.target, g.anchor ?? g.bounds);
  const [x0, y0, x1, y1] = t.box;
  const px = 2048;
  const [w, h] =
    x1 - x0 >= y1 - y0
      ? [px, Math.max(1, Math.round((px * (y1 - y0)) / (x1 - x0)))]
      : [Math.max(1, Math.round((px * (x1 - x0)) / (y1 - y0))), px];
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const ctx = c.getContext('2d')!;
  const view = fitView(t.box, w, h, 0);
  drawQuilt(ctx, doc, quilt, g, { dpr: 1, view, outlines: false, dark: false, target: false });
  // Keep only what's inside the overlay's outline.
  ctx.setTransform(view.scale, 0, 0, view.scale, view.tx, view.ty);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.beginPath();
  t.outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  await exportFile(
    `${quiltImageName(quilt)} - overlay`,
    await pngBytes(c.toDataURL(), view.scale, doc.units),
    'png',
  );
}

/** A quilt picture's name: with colorways, the one shown too, "<quilt> - <colorway>" (owner,
 *  2026-11-25). The picture check names its pictures the same way. */
export const quiltImageName = (quilt: Quilt) =>
  quilt.colorways?.length ? `${quilt.notecard.name} - ${shownName(quilt)}` : quilt.notecard.name;

export async function saveBlockImage(
  doc: RrqDoc,
  block: Block,
  coloring: string | undefined,
  libraryColors: readonly Color[],
) {
  await fabricsReady(doc);
  // No traces: a download is the block itself.
  const url = blockThumbnail(doc, { ...block }, 1024, false, coloring, libraryColors, false);
  // As the thumbnail draws it: its size (inches or cm) across 1024 px less a 4 px margin.
  const perUnit = (1024 - 8) / Math.max(...block.size);
  await exportFile(block.notecard.name, await pngBytes(url, perUnit, doc.units), 'png');
}
