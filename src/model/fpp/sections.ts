// Sections and sewing numbers on a block's foundation (spec 056, prototype I's Sections step).
// Section i is letter i; a numbered patch's number is its place in `patches` + 1; `painted` patches
// are in the section without a number yet. Pure: each returns a new foundation.
import type { Foundation } from '../schema/block';
import { findOrder, index, leaves, tidy, Timeout, type FppShape, type JoinTree } from './sew';
import { newId } from '../ids';

type Section = Foundation['sections'][number];

export interface Label {
  s: number;
  /** Sewing number, or null when painted on without one. */
  n: number | null;
}
/** Each labelled patch's section and number. */
export function labelsOf(f: Foundation | undefined): Map<string, Label> {
  const out = new Map<string, Label>();
  f?.sections.forEach((sec, s) => {
    sec.patches.forEach((id, i) => out.set(id, { s, n: i + 1 }));
    for (const id of sec.painted ?? []) out.set(id, { s, n: null });
  });
  return out;
}
/** Numbers used in section s. */
export const usedIn = (f: Foundation | undefined, s: number): Set<number> =>
  new Set((f?.sections[s]?.patches ?? []).map((_, i) => i + 1));
/** The lowest number not used in section s. */
export function lowestFree(f: Foundation | undefined, s: number): number {
  return (f?.sections[s]?.patches.length ?? 0) + 1;
}

const clone = (f: Foundation | undefined): Section[] =>
  (f?.sections ?? []).map((s) => ({
    ...s,
    patches: s.patches.slice(),
    ...(s.painted ? { painted: s.painted.slice() } : {}),
  }));
/** Sections up to index s exist. */
function upTo(secs: Section[], s: number): Section[] {
  while (secs.length <= s) secs.push({ id: newId(), patches: [] });
  return secs;
}
/** The patch out of every section (a numbered one's later numbers move down). */
function takeOut(secs: Section[], patch: string): void {
  for (const sec of secs) {
    sec.patches = sec.patches.filter((id) => id !== patch);
    if (sec.painted) {
      sec.painted = sec.painted.filter((id) => id !== patch);
      if (!sec.painted.length) delete sec.painted;
    }
  }
}
function done(secs: Section[]): Foundation {
  while (secs.length && !secs[secs.length - 1]!.patches.length && !secs[secs.length - 1]!.painted)
    secs.pop();
  return { sections: secs };
}

/**
 * Place number n of section s on a patch (it leaves any other section). A patch already holding
 * that number gives it up. Numbers can only follow on (n ≤ the section's count + 1).
 */
export function placeNumber(
  f: Foundation | undefined,
  patch: string,
  s: number,
  n: number,
): Foundation {
  const secs = upTo(clone(f), s);
  takeOut(secs, patch);
  const sec = secs[s]!;
  const at = Math.min(n - 1, sec.patches.length);
  if (at < sec.patches.length) sec.patches[at] = patch;
  else sec.patches.push(patch);
  return done(secs);
}
/** Paint a patch into section s without a number; one already in s keeps its number. */
export function paint(f: Foundation | undefined, patch: string, s: number): Foundation | null {
  const l = labelsOf(f).get(patch);
  if (l && l.s === s) return null;
  const secs = upTo(clone(f), s);
  takeOut(secs, patch);
  (secs[s]!.painted ??= []).push(patch);
  return done(secs);
}
/** Take a patch's label away. Null if it had none. */
export function erase(f: Foundation | undefined, patch: string): Foundation | null {
  if (!labelsOf(f).has(patch)) return null;
  const secs = clone(f);
  takeOut(secs, patch);
  return done(secs);
}
/**
 * Sections with painted patches get numbers in an order that sews (numbered ones first, as the
 * search starts from them). Returns the foundation and the letters no order was found for.
 */
export function numberPainted(
  f: Foundation,
  block: FppShape,
  deadline = Date.now() + 2000,
  /** Only this section (default: every one). */
  only?: number,
): { foundation: Foundation; failed: number[] } {
  const ix = index(block);
  const failed: number[] = [];
  const secs = clone(f).map((sec, s) => {
    if (!sec.painted?.length || (only !== undefined && s !== only)) return sec;
    let order: string[] | null = null;
    try {
      order = findOrder(ix, [...sec.patches, ...sec.painted], deadline);
    } catch (err) {
      if (!(err instanceof Timeout)) throw err;
    }
    if (!order) {
      failed.push(s);
      return sec;
    }
    const rest = { ...sec };
    delete rest.painted;
    return { ...rest, patches: order };
  });
  return { foundation: done(secs), failed };
}
/**
 * Section s split after its k-th number: the rest (k+1 on) becomes a new section right after it,
 * so every later section's letter moves up one. Painted patches stay with the first part.
 */
export function splitSection(
  f: Foundation,
  s: number,
  k: number,
  /** The rest in runs, each its own section (default: one). */
  runs?: string[][],
): Foundation {
  const secs = clone(f);
  const sec = secs[s];
  if (!sec || k < 1 || k >= sec.patches.length) return f;
  const rest = runs ?? [sec.patches.slice(k)];
  sec.patches = sec.patches.slice(0, k);
  secs.splice(s + 1, 0, ...rest.map((patches) => ({ id: newId(), patches: patches.slice() })));
  return done(secs);
}

/** A suggestion (patch ids per section, in sewing order) as a foundation. */
export const fromSections = (list: string[][]): Foundation => ({
  sections: list.map((patches) => ({ id: newId(), patches: patches.slice() })),
});

export interface Checked {
  /** Section index (letter). */
  s: number;
  /** Patch ids in the order checked: numbered, or an order found for painted ones. */
  order: string[];
  painted: number;
  /** For sections with painted patches: whether some order sews them (null: too big to check). */
  sews: boolean | null;
}
/**
 * The labelled sections to check: each in sewing order. A section with painted patches is checked in
 * an order found for it (time-limited). Empty sections are skipped.
 */
export function forChecking(
  f: Foundation | undefined,
  block: FppShape,
  deadline = Date.now() + 300,
): Checked[] {
  const ix = index(block);
  const out: Checked[] = [];
  f?.sections.forEach((sec, s) => {
    const ids = [...sec.patches, ...(sec.painted ?? [])];
    if (!ids.length) return;
    if (!sec.painted?.length) {
      out.push({ s, order: ids, painted: 0, sews: null });
      return;
    }
    let order: string[] | null = null,
      slow = false;
    try {
      order = findOrder(ix, ids, deadline);
    } catch (err) {
      if (!(err instanceof Timeout)) throw err;
      slow = true;
    }
    out.push({ s, order: order ?? ids, painted: sec.painted.length, sews: slow ? null : !!order });
  });
  return out;
}

/** Section s's numbers taken off (every section's without s): it keeps its patches, all painted
 *  (to number again). */
export function unnumber(f: Foundation | undefined, s?: number): Foundation {
  return done(
    clone(f).map((sec, i) => {
      if (s !== undefined && i !== s) return sec;
      const painted = [...sec.patches, ...(sec.painted ?? [])];
      return { ...sec, patches: [], ...(painted.length ? { painted } : {}) };
    }),
  );
}

/** Section s taken out: its patches go back to having no label (later letters move down one). */
export function dropSection(f: Foundation | undefined, s: number): Foundation {
  return done(clone(f).filter((_, i) => i !== s));
}
/** Every patch of section s, numbered and painted. */
export const sectionPatches = (f: Foundation | undefined, s: number): string[] => {
  const sec = f?.sections[s];
  return sec ? [...sec.patches, ...(sec.painted ?? [])] : [];
};
/** A proposal's sections (each in sewing order) put in: in place of section `s`, or after the
 *  quilter's own. */
export function withProposal(f: Foundation | undefined, list: string[][], s?: number): Foundation {
  const secs = clone(f);
  const add = fromSections(list).sections;
  if (s === undefined || !secs[s]) secs.push(...add);
  else secs.splice(s, 1, ...add);
  return done(secs);
}

/**
 * The sections in the order they join (as the status reads it: "Join A + D, then AD + B"), or null
 * when they're in it already. `tree` leaves are indices into `checked` (forChecking's sections).
 */
export function inJoinOrder(
  f: Foundation | undefined,
  tree: JoinTree | null,
  checked: readonly { s: number }[],
): Foundation | null {
  if (!f || !Array.isArray(tree)) return null;
  // Letters as they first come up in the joins read in turn (as joinText walks the tree).
  const seen: number[] = [];
  (function walk(t: JoinTree) {
    if (!Array.isArray(t)) return;
    walk(t[0]);
    walk(t[1]);
    for (const i of [...leaves(t[0]), ...leaves(t[1])]) if (!seen.includes(i)) seen.push(i);
  })(tidy(tree));
  const order = seen.map((i) => checked[i]!.s);
  if (order.every((s, i) => i === 0 || order[i - 1]! < s)) return null;
  const secs = clone(f);
  const rest = secs.filter((_, s) => !order.includes(s));
  return done([...order.map((s) => secs[s]!), ...rest]);
}
