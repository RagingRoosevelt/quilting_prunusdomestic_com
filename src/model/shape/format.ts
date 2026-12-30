// Quilt shapes in loaded files (spec 055, rrq v17): files are untrusted, so a shape the schema or
// the geometry can't use is dropped (the quilt is its rectangle) and reported, never a reason to
// refuse the whole project.
import Value from 'typebox/value';
import { QuiltShape } from '../schema/quilt';
import { isSkirt, shapeProblem } from './shape';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Layouts a shape can cut (FR-010: columns and rows, for now). */
export const takesShape = (style: unknown) =>
  style !== 'horizontal-strip' && style !== 'vertical-strip' && style !== 'custom-set';

/** Fields that belong to other kinds of shape. */
function strayFields(s: Raw): string[] {
  const kind = s.kind as QuiltShape['kind'];
  const out: string[] = [];
  if (kind !== 'regular' && kind !== 'irregular' && 'sides' in s) out.push('sides');
  if (kind !== 'irregular' && 'corners' in s) out.push('corners');
  if (!isSkirt(kind)) out.push(...['hole', 'slit', 'tree'].filter((k) => k in s));
  if ((kind === 'circle' || kind === 'treeSkirt') && 'turned' in s) out.push('turned');
  return out;
}

/** Each quilt's `shape` checked and repaired, before the project is validated as a whole. */
export function repairQuiltShapes(raw: unknown): { raw: unknown; report: string[] } {
  if (!isObject(raw) || !isObject(raw.project) || !Array.isArray(raw.project.quilts))
    return { raw, report: [] };
  const report: string[] = [];
  let changed = false;
  const quilts = raw.project.quilts.map((q: unknown) => {
    if (!isObject(q) || !('shape' in q)) return q;
    const name = isObject(q.notecard) && typeof q.notecard.name === 'string' ? q.notecard.name : '';
    const say = (why: string) => report.push(`Quilt "${name}": its shape ${why}.`);
    const drop = (why: string) => {
      say(`${why}, so it was left out (the quilt is a rectangle)`);
      changed = true;
      const next = { ...q };
      delete next.shape;
      return next;
    };
    let s = q.shape;
    if (isObject(s)) {
      const stray = strayFields(s);
      if (stray.length) {
        s = { ...s };
        for (const k of stray) delete (s as Raw)[k];
        say(`had settings for another shape (${stray.join(', ')}), left out`);
        changed = true;
      }
    }
    if (!Value.Check(QuiltShape, s)) return drop("couldn't be read");
    const why = shapeProblem(s);
    if (why) return drop(why);
    const layout = isObject(q.layout) ? q.layout : {};
    if (!takesShape(layout.style) && !s.off) {
      say('is kept switched off: this layout has no columns and rows');
      changed = true;
      return { ...q, shape: { ...s, off: true } };
    }
    return s === q.shape ? q : { ...q, shape: s };
  });
  return changed
    ? { raw: { ...raw, project: { ...raw.project, quilts } }, report }
    : { raw, report };
}
