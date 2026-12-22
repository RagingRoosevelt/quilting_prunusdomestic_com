// Changing an own item's id after a rename or a new author: `<author slug>.<name slug>` (as the
// built-in `rrquilts.<name>`), and every reference to it in the project follows.
import { produce } from 'immer';
import { authorSlug } from './identity';
import type { RrqDoc } from './schema/project';

/** Every item id in the project (blocks, palettes, colors, fabrics, EPP shapes and rosettes). */
export function projectItemIds(doc: RrqDoc): Set<string> {
  const p = doc.project;
  return new Set(
    [
      ...p.blocks,
      ...p.palette.colors,
      ...p.palette.fabrics,
      ...(p.palette.collections ?? []),
      ...(p.eppShapes ?? []),
      ...(p.rosettes ?? []),
    ].map((x) => x.id),
  );
}

/** The id an item named `name` by `author` gets; `id` itself when that's what it has already. A
 *  `-2`, `-3`… keeps it apart from the project's other ids. */
export function proposedId(id: string, author: string, name: string, taken: Set<string>): string {
  const base = `${authorSlug(author)}.${authorSlug(name).slice(0, 60)}`;
  if (id === base) return id;
  let next = base;
  for (let i = 2; taken.has(next) && next !== id; i++) next = `${base}-${i}`;
  return next;
}

/** The project with item `from` renamed `to`, everywhere it's referred to: as a value or a key,
 *  plain, after a kind (`fabric:<id>`), or as a rosette's block (`<id>-epp`). */
export function renameItemId(doc: RrqDoc, from: string, to: string): RrqDoc {
  if (from === to) return doc;
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^([a-z]+:)?${esc}(-epp)?$`);
  const swap = (s: string) => (re.test(s) ? s.replace(re, (_, k = '', e = '') => k + to + e) : s);
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return swap(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [swap(k), walk(x)]));
    return v;
  };
  return produce(doc, (d) => {
    d.project = walk(doc.project) as RrqDoc['project'];
  });
}
