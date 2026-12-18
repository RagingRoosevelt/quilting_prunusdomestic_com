// File size profiler (Help › About, owner 2026-12-18): which parts of a project file take its
// bytes, as a tree for a treemap. Each part is measured as the app lays it out when saving
// (`format` in json.ts: indented, short values on one line), so a part's size doesn't depend on
// the rest of the file.

import { format } from './json';

export interface SizeNode {
  label: string;
  /** Bytes in the saved file. */
  bytes: number;
  children?: SizeNode[];
}

const enc = new TextEncoder();
const size = (s: string) => enc.encode(s).length;

/** What to call an array item: its name, its id, or its place. */
function itemLabel(v: unknown, i: number): string {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    const card = o.notecard as { name?: unknown } | undefined;
    for (const n of [card?.name, o.name, o.title, o.id, o.space, o.hash])
      if (typeof n === 'string' && n) return n;
  }
  return `#${i + 1}`;
}

/** The parts of `v` (laid out at `indent`), each with the bytes of its own lines. */
function partsOf(v: unknown, indent: string): SizeNode[] | undefined {
  if (v === null || typeof v !== 'object') return undefined;
  const pad = indent + '  ';
  const entries: [string, string, unknown][] = Array.isArray(v)
    ? v.map((x, i) => [itemLabel(x, i), '', x])
    : Object.entries(v)
        .filter(([, x]) => x !== undefined && typeof x !== 'function')
        .map(([k, x]) => [k, `${JSON.stringify(k)}: `, x]);
  const out = entries.map(([label, key, x]) => {
    // The part's line(s): indent, key, value and the ",\n" after it.
    const n: SizeNode = { label, bytes: size(`${pad}${key}${format(x, pad)},\n`) };
    const kids = partsOf(x, pad);
    if (kids?.length) n.children = kids;
    return n;
  });
  return out;
}

/** The size tree of a file's text; null when it isn't JSON. */
export function profileText(text: string, label = 'File'): SizeNode | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  // The file's real size; parts are as the app would write them (a file saved elsewhere, compact
  // or differently indented, may not add up exactly).
  const root: SizeNode = { label, bytes: size(text) };
  const kids = partsOf(v, '');
  if (kids?.length) root.children = kids;
  return root;
}

/**
 * A node's children for the chart, largest first: those under `min` of the parent are put
 * together as "N more".
 */
export function shown(n: SizeNode, min = 0.005): SizeNode[] {
  const list = [...(n.children ?? [])].sort((a, b) => b.bytes - a.bytes);
  const big = list.filter((c) => c.bytes >= n.bytes * min);
  const small = list.slice(big.length);
  if (small.length > 1)
    big.push({
      label: `${small.length} more`,
      bytes: small.reduce((s, c) => s + c.bytes, 0),
      children: small,
    });
  else big.push(...small);
  return big;
}

export interface Tile {
  node: SizeNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Squarified treemap (Bruls, Huizing, van Wijk): `nodes` (largest first) laid in the box. */
export function squarify(nodes: readonly SizeNode[], x: number, y: number, w: number, h: number) {
  const out: Tile[] = [];
  const total = nodes.reduce((s, n) => s + n.bytes, 0);
  if (!total || w <= 0 || h <= 0) return out;
  const k = (w * h) / total;
  let rest = nodes.filter((n) => n.bytes > 0).map((n) => ({ n, a: n.bytes * k }));
  const worst = (row: { a: number }[], side: number) => {
    const s = row.reduce((t, r) => t + r.a, 0);
    const max = Math.max(...row.map((r) => r.a));
    const min = Math.min(...row.map((r) => r.a));
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
  };
  while (rest.length) {
    const side = Math.min(w, h);
    const row = [rest[0]!];
    let i = 1;
    while (i < rest.length && worst([...row, rest[i]!], side) <= worst(row, side))
      row.push(rest[i++]!);
    rest = rest.slice(i);
    const s = row.reduce((t, r) => t + r.a, 0);
    if (w >= h) {
      // A column on the left.
      const cw = s / h;
      let cy = y;
      for (const r of row) {
        out.push({ node: r.n, x, y: cy, w: cw, h: r.a / cw });
        cy += r.a / cw;
      }
      x += cw;
      w -= cw;
    } else {
      // A row along the top.
      const rh = s / w;
      let cx = x;
      for (const r of row) {
        out.push({ node: r.n, x: cx, y, w: r.a / rh, h: rh });
        cx += r.a / rh;
      }
      y += rh;
      h -= rh;
    }
  }
  return out;
}

/** "12.3 KB", "1.4 MB". */
export function sizeText(bytes: number): string {
  if (bytes < 1000) return `${Math.round(bytes)} bytes`;
  if (bytes < 1e6) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / 1e6).toFixed(2)} MB`;
}
