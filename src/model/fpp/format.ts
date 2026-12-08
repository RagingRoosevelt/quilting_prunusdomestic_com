// FPP blocks in files (spec 056): repairs for what the schema can't check. Files are untrusted:
// what doesn't fit is dropped and reported, never a reason to refuse the file.
import type { Block, Foundation } from '../schema/block';

/** Whether a block is a foundation paper piecing block. */
export const isFpp = (b: Block): boolean => b.kind === 'seam' && !!b.fpp;

/**
 * A foundation's sections kept to `patchIds`: a patch in at most one section (numbered first),
 * unknown ids dropped, trailing empty sections removed (a section's letter is its place). Returns the cleaned foundation and how many ids went.
 */
export function cleanFoundation(
  f: Foundation,
  patchIds: Set<string>,
): { foundation: Foundation; dropped: number } {
  const seen = new Set<string>();
  let dropped = 0;
  const keep = (ids: string[]) =>
    ids.filter((id) => {
      if (!patchIds.has(id) || seen.has(id)) {
        dropped++;
        return false;
      }
      seen.add(id);
      return true;
    });
  const sections: Foundation['sections'] = [];
  for (const sec of f.sections) {
    const { painted: oldPainted, ...rest } = sec;
    const patches = keep(sec.patches);
    const painted = keep(oldPainted ?? []);
    sections.push({ ...rest, patches, ...(painted.length ? { painted } : {}) });
  }
  // A section's letter is its place: empty sections between keep the letters; trailing ones go.
  while (
    sections.length &&
    !sections[sections.length - 1]!.patches.length &&
    !sections[sections.length - 1]!.painted
  )
    sections.pop();
  return { foundation: { sections }, dropped };
}

/**
 * Repair one block: `fpp` only on seam blocks; FPP sections only of the block's patches; palette
 * ids only of known colors (`colorIds`; omit to keep them). Returns the block (same object when
 * nothing changed) and what was dropped.
 */
export function repairFppBlock(
  block: Block,
  colorIds?: Set<string>,
): { block: Block; report: string[] } {
  const report: string[] = [];
  let b = block;
  if (b.fpp && b.kind !== 'seam') {
    const rest = { ...b };
    delete rest.fpp;
    b = rest;
    report.push(`block ${block.id}: only drawn (seam) blocks can be FPP blocks; FPP part dropped`);
  }
  if (b.kind === 'seam' && b.foundation) {
    const { foundation, dropped } = cleanFoundation(
      b.foundation,
      new Set(b.patches.map((p) => p.id)),
    );
    if (dropped) {
      b = { ...b, foundation };
      report.push(
        `block ${block.id}: ${dropped} section entr${dropped === 1 ? 'y' : 'ies'} dropped (not this block's patches, or in two sections)`,
      );
    }
  }
  // Early 0.11 development files kept poster printing under `fpp` (now `poster`, any block).
  const old = (b.fpp as { poster?: Block['poster'] } | undefined)?.poster;
  if (b.fpp && old) {
    const fpp: Record<string, unknown> = { ...b.fpp };
    delete fpp.poster;
    b = { ...b, fpp, ...(b.poster ? {} : { poster: old }) };
  }
  if (b.kind === 'seam' && b.fpp?.palette && colorIds) {
    const palette = b.fpp.palette.filter((id) => colorIds.has(id));
    if (palette.length !== b.fpp.palette.length) {
      b = { ...b, fpp: { ...b.fpp, palette } };
      report.push(`block ${block.id}: FPP colors no longer in the project dropped`);
    }
  }
  return { block: b, report };
}
