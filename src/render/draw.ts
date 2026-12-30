// Draw a quilt on a 2-D canvas. View maps quilt units → CSS pixels; `dpr` scales to device pixels.
import type { Generated, Slot } from '@/model/layout/slots';
import type { Block } from '@/model/schema/block';
import { fillKey } from '@/model/coloring';
import { slotColoring } from '@/model/data-quilt';
import type { ColoringBody, Fill } from '@/model/schema/coloring';
import type { Color, Fabric } from '@/model/schema/palette';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt, QuiltTarget } from '@/model/schema/quilt';
import { shownColorway, swapper } from '@/model/colorways';
import { OVERLAY_TINT, overlayFill, placeTarget } from '@/model/targets';
import { takesBlock } from '@/editor/scope';
import { mul, type M } from './affine';
import { blockPaths, toPath2D } from './paths';
import { placementMatrix } from './placement';
import { fabricFill } from './fabric-images';
import { glowGroup, glowPath, spotGlow, type GlowShape } from './glow';
import { PLAIN_BLOCK, PLAIN_PATCH } from '@/model/plain';
import { expandAll, lookupEpp } from '@/model/epp/expand';

export interface View {
  scale: number;
  tx: number;
  ty: number;
}

export interface DrawOptions {
  dpr: number;
  view: View;
  outlines: boolean;
  /** Show each placed block's name over it. */
  labels?: boolean;
  hover?: string | null;
  selected?: Set<string>;
  /** Spaces given a slight glow (a data quilt's flash: those matching only part of what's picked). */
  soft?: Set<string>;
  /** Fill keys (before the colorway's swaps): their patches glow, the others pale (a colorway's
   *  map, its row hovered or its color tapped). */
  spot?: ReadonlySet<string> | undefined;
  /** A block id: the spaces holding it glow, the others pale (pointed at in the tray). */
  spotBlock?: string | null | undefined;
  /** Visual theme: patch outline and empty-space colors. */
  dark: boolean;
  /** Draw the quilt's reference overlay when it's switched on (the editor, a Details download);
   *  thumbnails and list downloads leave it out. */
  target?: boolean;
  /** An EPP quilt's Cut to size being sized: the pieces it cuts away drawn faded, not left out. */
  cutFade?: boolean;
  /** Draw the spaces see-through at this opacity (a block about to be set, over the old one,
   *  which is first washed out so the new one reads). */
  ghost?: number;
}

const slotPaths = new WeakMap<Slot, Path2D>();
const slotPath = (s: Slot) => {
  let p = slotPaths.get(s);
  if (!p) slotPaths.set(s, (p = toPath2D(s.outline, [1, 1])));
  return p;
};

let hatchCache: { dark: boolean; pattern: CanvasPattern | null } | undefined;
function hatch(ctx: CanvasRenderingContext2D, dark: boolean) {
  if (hatchCache?.dark !== dark) {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const g = c.getContext('2d')!;
    g.fillStyle = dark ? '#3a3a3a' : '#f2f2f2';
    g.fillRect(0, 0, 8, 8);
    g.strokeStyle = dark ? '#555' : '#c8c8c8';
    g.beginPath();
    g.moveTo(0, 8);
    g.lineTo(8, 0);
    g.stroke();
    hatchCache = { dark, pattern: ctx.createPattern(c, 'repeat') };
  }
  return hatchCache.pattern ?? '#ddd';
}

/** A data paint's place before it's worked out (spec 025). */
export const DATA_PLACE = 'rgb(200,206,214)';

/**
 * Fill → fill style. `extra`: library colors/fabrics not (yet) in the project, e.g. for library
 * blocks. With `canvas`, fabrics draw as true-scale image patterns (spec 014); without, as their
 * average color.
 */
export function colorLookup(
  doc: RrqDoc,
  extra: readonly Color[] = [],
  canvas?: { ctx: CanvasRenderingContext2D; devicePerUnit: number },
  extraFabrics: readonly Fabric[] = [],
) {
  const colors = new Map(
    [...extra, ...doc.project.palette.colors].map((c) => [c.id, `rgb(${c.rgb.join(',')})`]),
  );
  const fabrics = new Map([...extraFabrics, ...doc.project.palette.fabrics].map((f) => [f.id, f]));
  return (f: Fill | undefined): string | CanvasPattern | undefined => {
    if (!f) return undefined;
    // A data paint not worked out (no data plan, no unit): a place, not a color (spec 025).
    if ('data' in f) return DATA_PLACE;
    if ('color' in f) return colors.get(f.color);
    const fab = fabrics.get(f.fabric);
    if (!fab) return undefined;
    return canvas
      ? fabricFill(canvas.ctx, fab, f, canvas.devicePerUnit)
      : `rgb(${fab.average.join(',')})`;
  };
}

/** Draw one block's patches with a coloring, in the current transform (block design units). With
 *  `spot`, the patches of other colors are paled, and those of its colors returned. */
export function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: Block,
  coloring: ColoringBody | undefined,
  fillOf: ReturnType<typeof colorLookup>,
  opts: {
    outlines: boolean;
    lineWidth: number;
    dark: boolean;
    spot?: ReadonlySet<string> | undefined;
  },
) {
  for (const p of blockPaths(block)) {
    ctx.fillStyle = fillOf(coloring?.fills[p.id]) ?? hatch(ctx, opts.dark);
    ctx.fill(p.path);
  }
  const lit =
    opts.spot === undefined
      ? undefined
      : blockPaths(block).filter((p) => opts.spot!.has(fillKey(coloring?.fills[p.id])));
  if (lit) {
    ctx.fillStyle = paled(opts.dark);
    for (const p of blockPaths(block)) if (!lit.includes(p)) ctx.fill(p.path);
  }
  if (opts.outlines) {
    ctx.lineWidth = opts.lineWidth;
    ctx.strokeStyle = opts.dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    for (const p of blockPaths(block)) ctx.stroke(p.path);
  }
  return lit;
}

/** A wash over patches outside the spotlight. */
const paled = (dark: boolean) => (dark ? 'rgba(40,40,40,0.75)' : 'rgba(255,255,255,0.75)');

export function drawQuilt(
  ctx: CanvasRenderingContext2D,
  doc: RrqDoc,
  quilt: Quilt,
  generated: Generated,
  o: DrawOptions,
) {
  const blocks = new Map(doc.project.blocks.map((b) => [b.id, b]));
  // The quilt's shown colorway swaps colors and fabrics as they're drawn.
  const lookup = colorLookup(doc, [], { ctx, devicePerUnit: o.dpr * o.view.scale });
  const swap = swapper(shownColorway(quilt));
  const fillOf: typeof lookup = (f) => lookup(swap(f));
  const base: M = [
    o.dpr * o.view.scale,
    0,
    0,
    o.dpr * o.view.scale,
    o.dpr * o.view.tx,
    o.dpr * o.view.ty,
  ];
  const px = 1 / (o.dpr * o.view.scale); // one device pixel in quilt units
  // With `spot`: the pieces of that color (lit) and the others (their edges give the glow's
  // inner half).
  const lit: GlowShape[] = [];
  const rest: GlowShape[] = [];

  if (o.cutFade && quilt.layout.style === 'epp') {
    ctx.setTransform(...base);
    drawEppPieces(ctx, doc, quilt, fillOf, px, o, true);
  }
  ctx.globalAlpha = o.ghost ?? 1;
  // A shaped quilt (spec 055): the spaces kept inside the shape, whatever a space's own outline;
  // its borders inside the finished edge.
  const shape = generated.shape && toPath2D(generated.shape.outline, [1, 1]);
  const finished = shape && generated.slots.some((s) => s.kind === 'border');
  if (shape) {
    ctx.save();
    ctx.setTransform(...base);
    ctx.clip(shape);
  }
  let inBorders = false;
  for (const slot of generated.slots) {
    if (finished && !inBorders && slot.kind === 'border') {
      inBorders = true;
      ctx.restore();
      ctx.save();
      ctx.setTransform(...base);
      ctx.clip(toPath2D(generated.edge, [1, 1]));
    }
    ctx.setTransform(...base);
    const content = quilt.layers[0].slots[slot.id];
    const block: Block | undefined = content && blocks.get(content.block);
    const outline = slotPath(slot);
    if (o.ghost !== undefined) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = paled(o.dark);
      ctx.fill(outline);
      ctx.globalAlpha = o.ghost;
    }
    if (!content || !block) {
      ctx.fillStyle = o.dark ? '#2b2b2b' : '#fbfbfb';
      ctx.fill(outline);
      ctx.lineWidth = px;
      ctx.strokeStyle = o.dark ? '#555' : '#c9c9c9';
      ctx.stroke(outline);
      if (o.spot !== undefined) rest.push({ path: outline, m: base });
      continue;
    }
    if (block.id === PLAIN_BLOCK) {
      // Plain pieces (sashes, setting pieces, borders) fill their own outline, whatever block
      // square the space maps (a setting piece's square is the turned block before cutting).
      const coloring = slotColoring(quilt, slot.id, block);
      ctx.fillStyle = fillOf(coloring?.fills[PLAIN_PATCH]) ?? hatch(ctx, o.dark);
      ctx.fill(outline);
      const on = !!o.spot?.has(fillKey(coloring?.fills[PLAIN_PATCH]));
      if (o.spot !== undefined) (on ? lit : rest).push({ path: outline, m: base });
      if (o.spot !== undefined && !on) {
        ctx.fillStyle = paled(o.dark);
        ctx.fill(outline);
      }
      if (o.outlines) {
        ctx.lineWidth = px;
        ctx.strokeStyle = o.dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
        ctx.stroke(outline);
      }
      continue;
    }
    ctx.save();
    ctx.clip(outline);
    const m = placementMatrix(slot, content, block);
    ctx.setTransform(...mul(base, m));
    const unitsPerPx = px / Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    const on = drawBlock(ctx, block, slotColoring(quilt, slot.id, block), fillOf, {
      outlines: o.outlines,
      spot: o.spot,
      lineWidth: unitsPerPx,
      dark: o.dark,
    });
    if (on) {
      const at = mul(base, m);
      for (const p of blockPaths(block))
        (on.includes(p) ? lit : rest).push({
          path: p.path,
          m: at,
          clip: { path: outline, m: base },
        });
    }
    ctx.restore();
    if (o.spotBlock && o.spot === undefined) {
      const on = content.block === o.spotBlock;
      (on ? lit : rest).push({ path: outline, m: base });
      if (!on) {
        ctx.setTransform(...base);
        ctx.fillStyle = paled(o.dark);
        ctx.fill(outline);
      }
    }
  }
  if (shape) {
    ctx.restore();
    // Where the blocks are trimmed, and the finished edge round the borders.
    ctx.setTransform(...base);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 * px;
    ctx.strokeStyle = o.dark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)';
    ctx.stroke(shape);
    if (finished) ctx.stroke(toPath2D(generated.edge, [1, 1]));
  }
  ctx.globalAlpha = 1;
  glowGroup(ctx, lit, rest, o.dpr, spotGlow(complement(OVERLAY_TINT, 120)));

  ctx.setTransform(...base);
  if (quilt.layout.style === 'epp') drawEppPieces(ctx, doc, quilt, fillOf, px, o);
  if (o.labels) drawLabels(ctx, quilt, generated, blocks, base, o.dpr);
  // A shaped quilt has no reference overlay: the toggle shows one or the other (spec 055).
  const overlay = o.target && quilt.target?.visible && !generated.shape;
  if (overlay)
    drawTarget(ctx, quilt.target!, generated.bounds, generated.anchor ?? generated.bounds, px);
  // Hovered and found spaces: a glowing outline over everything, in one of three hues spread
  // round the wheel from the overlay's tint (none near it): the opposite for data blocks, a third
  // of the way round each side for other spaces that take blocks and for patch-only ones.
  // A ghost leaves the overlay to the quilt under it, but glows in its hues.
  const tint =
    overlay || (o.ghost !== undefined && quilt.target?.visible)
      ? (quilt.target!.tint ?? OVERLAY_TINT)
      : OVERLAY_TINT;
  const glows = {
    data: complement(tint),
    block: complement(tint, 120),
    other: complement(tint, 240),
  };
  for (const slot of generated.slots) {
    const hi =
      slot.id === o.hover ? 2.5 : o.selected?.has(slot.id) ? 3 : o.soft?.has(slot.id) ? 1 : 0;
    if (!hi) continue;
    // A slight glow (soft): a fainter, tighter halo.
    const soft = hi === 1;
    const content = quilt.layers[0].slots[slot.id];
    // Spaces that take blocks (setting and cut-down edge pieces too) as blocks; patch-only ones
    // (sashing, borders, strips, one-patch pieces) as the rest.
    const glow = !takesBlock(slot)
      ? glows.other
      : content && blocks.get(content.block)?.data
        ? glows.data
        : glows.block;
    // In device pixels (`px`), blurred by 10 (2 when soft) CSS pixels.
    glowPath(ctx, slotPath(slot), px, o.dpr, {
      color: glow,
      width: hi,
      blur: soft ? 2 : 10,
      halo: { width: soft ? 3 : hi + 4, alpha: soft ? 0.15 : 0.45 },
    });
  }
}

/**
 * An EPP quilt's pieces and closing pieces (spec 027), in quilt units (1U × the layout's unit),
 * colored through the shown colorway. With Cut to size, clipped to the cut; `faded`: all of them,
 * see-through (drawn first, under the borders, while the cut is sized).
 */
function drawEppPieces(
  ctx: CanvasRenderingContext2D,
  doc: RrqDoc,
  quilt: Quilt,
  fillOf: (f: Fill | undefined) => string | CanvasPattern | undefined,
  px: number,
  o: DrawOptions,
  faded = false,
) {
  if (quilt.layout.style !== 'epp' || !quilt.epp) return;
  const u = quilt.layout.unit;
  const edge = quilt.layout.edge;
  const lookup = lookupEpp(doc.project, quilt.epp.shapes ?? []);
  const close = edge.kind === 'close' ? edge.fill : undefined;
  const polys = [
    ...expandAll(quilt.epp.pieces, lookup).map((l) => ({ poly: l.poly, fill: l.fill })),
    ...(quilt.epp.closing ?? []).map((c) => ({ poly: c.outline, fill: close })),
  ];
  const draw = () => {
    for (const p of polys) {
      ctx.beginPath();
      p.poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * u, y * u) : ctx.moveTo(x * u, y * u)));
      ctx.closePath();
      ctx.fillStyle = fillOf(p.fill) ?? (o.dark ? '#555' : '#ffffff');
      ctx.fill();
      if (o.outlines) {
        ctx.lineWidth = px;
        ctx.strokeStyle = o.dark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
        ctx.stroke();
      }
    }
  };
  ctx.save();
  if (faded) {
    ctx.globalAlpha = 0.3;
    draw();
  } else if (edge.kind === 'cut') {
    const [x0, y0, x1, y1] = edge.rect;
    ctx.beginPath();
    ctx.rect(x0 * u, y0 * u, (x1 - x0) * u, (y1 - y0) * u);
    ctx.clip();
  }
  if (!faded) draw();
  ctx.restore();
}

/** A hue `turn` degrees round from a `#rrggbb` color's (default: the opposite), bright and
 *  saturated (an outline that stands out). */
export function complement(hex: string, turn = 180): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `hsl(${Math.round((h * 60 + turn + 360) % 360)} 100% 50%)`;
}

/** A target size (spec 006 FR-001a): a see-through, dashed outline centered on the quilt, with a
 *  bed's mattress top dotted inside. */
function drawTarget(
  ctx: CanvasRenderingContext2D,
  target: QuiltTarget,
  bounds: [number, number, number, number],
  anchor: [number, number, number, number],
  px: number,
) {
  const p = placeTarget(target, anchor);
  const path = new Path2D();
  p.outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  ctx.save();
  const tint = target.tint ?? OVERLAY_TINT;
  ctx.fillStyle = overlayFill(tint, target.opacity);
  if (target.invert) {
    // Shade the quilt outside the shape, out to the quilt's edge.
    const [x0, y0, x1, y1] = bounds;
    const shade = new Path2D();
    shade.rect(x0, y0, x1 - x0, y1 - y0);
    shade.addPath(path);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.fill(shade, 'evenodd');
    ctx.restore();
  } else ctx.fill(path);
  ctx.strokeStyle = tint;
  ctx.lineWidth = 2 * px;
  ctx.setLineDash([6 * px, 4 * px]);
  ctx.stroke(path);
  if (p.core) {
    ctx.lineWidth = px;
    ctx.setLineDash([2 * px, 3 * px]);
    ctx.strokeRect(...p.core);
  }
  ctx.restore();
}

/** The quilt's bounds grown to take in a visible target outline (placed on `anchor`). */
export function boundsWithTarget(
  quilt: Quilt,
  bounds: [number, number, number, number],
  anchor: [number, number, number, number] = bounds,
): [number, number, number, number] {
  if (!quilt.target?.visible) return bounds;
  const b = placeTarget(quilt.target, anchor).box;
  return [
    Math.min(bounds[0], b[0]),
    Math.min(bounds[1], b[1]),
    Math.max(bounds[2], b[2]),
    Math.max(bounds[3], b[3]),
  ];
}

/** Block names centered on their placements (screen-space text, skipped where too small). */
function drawLabels(
  ctx: CanvasRenderingContext2D,
  quilt: Quilt,
  generated: Generated,
  blocks: Map<string, Block>,
  base: M,
  dpr: number,
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const slot of generated.slots) {
    const content = quilt.layers[0].slots[slot.id];
    const block = content && blocks.get(content.block);
    if (!block || block.notecard.tags?.includes('system')) continue;
    const [a, b, c, d, e, f] = mul(base, slot.transform);
    const width = Math.min(Math.hypot(a, b), Math.hypot(c, d)); // device px
    if (width < 48 * dpr) continue;
    const size = Math.min(13 * dpr, width / 6);
    ctx.font = `${size}px sans-serif`;
    let text = block.notecard.name;
    const max = width * 0.9 - size;
    while (text.length > 1 && ctx.measureText(text).width > max) text = text.slice(0, -2) + '…';
    const x = a / 2 + c / 2 + e;
    const y = b / 2 + d / 2 + f;
    const w = ctx.measureText(text).width + size;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(text, x, y);
  }
}

/** Scale/offset that fits `bounds` (quilt units) inside a w×h CSS-pixel area with a margin. */
export function fitView(
  bounds: [number, number, number, number],
  w: number,
  h: number,
  margin = 24,
): View {
  const [x0, y0, x1, y1] = bounds;
  const s = Math.max(0.01, Math.min((w - 2 * margin) / (x1 - x0), (h - 2 * margin) / (y1 - y0)));
  return { scale: s, tx: (w - (x1 - x0) * s) / 2 - x0 * s, ty: (h - (y1 - y0) * s) / 2 - y0 * s };
}
