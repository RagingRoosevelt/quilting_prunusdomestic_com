// Apply a seam-line drawing change to a block in a project, keeping patch ids and colors stable.
import { produce } from 'immer';
import { pathPolygon } from '../geometry/path';
import type { Drawing } from '../schema/block';
import type { RrqDoc } from '../schema/project';
import { remapRecolors } from '../colorways';
import { deriveSeamPatches } from './derive';
import { assignIds, remapColoring, remapSections } from './remap';

export interface SeamEditResult {
  doc: RrqDoc;
  /** Segments not connected to the outline (shown to the user). */
  unconnected: string[];
}

/** Returns an updated copy of the document; the input is not modified. */
export function applySeamEdit(
  doc: RrqDoc,
  blockId: string,
  drawing: Drawing,
  /** A month data block's variant (spec 025) to edit instead of its own drawing. */
  variant?: number,
): SeamEditResult {
  const original = doc.project.blocks.find((b) => b.id === blockId);
  if (original?.kind !== 'seam') throw new Error(`Block ${blockId} is not a seam-line block.`);
  const part = variant ? original.data?.variants?.find((v) => v.days === variant) : original;
  if (!part) throw new Error(`Block ${blockId} has no ${variant}-day variant.`);
  const size = original.size;
  const derived = deriveSeamPatches(drawing, size, original.shape);
  const old = part.patches.map((p) => ({ id: p.id, poly: pathPolygon(p.path, size) }));
  const oldIds = new Set(old.map((p) => p.id));
  // Ids stay apart from the block's other drawings (its own or another variant's).
  const others = new Set(
    [original, ...(original.data?.variants ?? [])]
      .filter((x) => x !== part)
      .flatMap((x) => x.patches.map((p) => p.id)),
  );
  const assignments = assignIds(old, derived.patches, others);
  // A quilt shows a variant as its own block (`variantId`).
  const shownId = variant ? `${blockId}-v${variant}` : blockId;

  const out = produce(doc, (draft) => {
    const block = draft.project.blocks.find((b) => b.id === blockId);
    if (block?.kind !== 'seam') return;
    const target = variant ? block.data!.variants!.find((v) => v.days === variant)! : block;

    target.drawing = drawing;
    target.patches = derived.patches.map((p, i) => ({ id: assignments[i]!.id, path: p.path }));
    if (derived.unconnected.length) target.unconnected = derived.unconnected;
    else delete target.unconnected;
    block.colorings = block.colorings.map((c) => remapColoring(c, assignments, oldIds));
    // Sections follow the drawing they belong to (a variant has its own, spec 056).
    if (target.foundation) {
      target.foundation.sections = remapSections(target.foundation.sections, assignments);
    }

    // Quilt colorings used by placements of this block follow the same mapping.
    for (const q of draft.project.quilts) {
      const used = new Set<string>();
      for (const s of Object.values(q.layers[0].slots))
        if (s.block === shownId) used.add(s.coloring);
      for (const item of q.layers.flatMap((l) => l.items)) {
        if (item.ref === shownId && item.coloring) used.add(item.coloring);
      }
      for (const id of used) {
        const c = q.colorings[id];
        if (c) q.colorings[id] = remapColoring(c, assignments, oldIds);
      }
      remapRecolors(q, shownId, (c) => remapColoring(c, assignments, oldIds));
    }
  });
  return { doc: out, unconnected: derived.unconnected };
}
