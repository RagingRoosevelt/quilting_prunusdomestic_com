# Contract: format changes for quilt shapes

## rrq 16 → 17 (rrqbl, rrqepp, rrqplt, rrqlib, rrqconf unchanged)

TypeBox additions (`src/model/schema/quilt.ts`):

```ts
const Pt = Type.Tuple([Type.Number(), Type.Number()]);
export const QuiltShapeKind = Type.Union([
  'circle', 'diamond45', 'diamond60', 'regular', 'irregular', 'treeSkirt', 'hexSkirt',
].map((k) => Type.Literal(k)));
export const QuiltShape = Type.Object({
  kind: QuiltShapeKind,
  size: Type.Number({ exclusiveMinimum: 0 }),
  sides: Type.Optional(Type.Integer({ minimum: 3, maximum: 12 })),
  corners: Type.Optional(Type.Array(Pt, { minItems: 3, maxItems: 12 })),
  turned: Type.Optional(Type.Boolean()),
  hole: Type.Optional(Type.Number({ exclusiveMinimum: 0 })),
  slit: Type.Optional(Type.Number({ exclusiveMinimum: 0 })),
  tree: Type.Optional(Type.Number({ exclusiveMinimum: 0 })),
  at: Pt,
  off: Type.Optional(Type.Literal(true)),
});
// Quilt: shape: Type.Optional(QuiltShape)
// Layouts straight-set, on-point, variable-point / diamond-point: flow (as one-patch's)
```

Validation on load (untrusted files, `io.ts`), each reported:
- `sides` missing on `regular`/`irregular`, `corners` count ≠ `sides`, an irregular outline that
  doesn't close or crosses itself, a skirt `hole` too big for its `size` (over 0.8 of it) or a
  `slit` wider than 0.9 of the hole: the shape is dropped.
- Fields for another kind (`hole` on a circle…): dropped.
- A shape on a strip or custom-set layout: kept, treated as `off`.
- Slot ids are unchanged in grammar; in a shaped quilt ids outside the shape are kept (hidden), not
  dangling.

Migration: `migrations[16]` identity (version bump only).

Published: `public/schemas/rrq.v17.json` (`npm run schema`), `public/schemas/formats.json` (rrq 17).
Fixtures at release: `test/fixtures/formats/rrq-v17.rrq`, `demo-v17.rrq` with a quilt per new layout
capability (a shaped quilt per shape kind, a turned straight set and on-point), `demo-v17/` PNGs.
`export-import.spec.ts` extras gain a shaped quilt with borders and hidden blocks (`withV17`).
