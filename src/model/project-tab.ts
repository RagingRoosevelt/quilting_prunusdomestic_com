// The Sketchbook tab a project opens on: the first, in tab order, with the project's own items.
import type { RrqDoc } from './schema/project';
import { isLibraryItem } from './library-items';
import { isFpp } from './fpp/format';
import { projectPalettes } from './project-palettes';

export type ProjectTab = 'quilts' | 'blocks' | 'fpp' | 'epp' | 'colors';

export function firstTab(doc: RrqDoc): ProjectTab {
  const p = doc.project;
  const mine = p.blocks.filter((b) => !b.notecard.tags?.includes('system') && !isLibraryItem(b));
  const has: [ProjectTab, boolean][] = [
    ['quilts', p.quilts.length > 0],
    ['blocks', mine.some((b) => !isFpp(b))],
    ['fpp', mine.some(isFpp)],
    ['epp', (p.eppShapes?.length ?? 0) + (p.rosettes?.length ?? 0) > 0],
    ['colors', projectPalettes(doc).length > 0],
  ];
  return has.find(([, x]) => x)?.[0] ?? 'quilts';
}
