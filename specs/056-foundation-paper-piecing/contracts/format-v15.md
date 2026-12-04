# Contract: format changes for FPP blocks

## rrq 14 → 15, rrqbl 5 → 6, rrqlib 9 → 10

TypeBox additions (`src/model/schema/block.ts`):

```ts
export const FppFrame = Type.Object({
  x: Type.Number(), y: Type.Number(),
  w: Type.Number({ exclusiveMinimum: 0 }), h: Type.Number({ exclusiveMinimum: 0 }),
});
export const FppReference = Type.Object({
  image: Asset,
  source: Type.Object({
    name: Type.String({ maxLength: 255 }),
    width: Type.Integer({ minimum: 1 }), height: Type.Integer({ minimum: 1 }),
  }),
  frame: FppFrame,
  crop: Type.Optional(FppFrame), // source pixels
});
export const FppInfo = Type.Object({
  reference: Type.Optional(FppReference),
  palette: Type.Optional(Type.Array(ItemId, { maxItems: 64 })),
});
// blockBase: fpp: Type.Optional(FppInfo)  (valid only with kind 'seam': checked in io.ts)
// Foundation section: painted: Type.Optional(Type.Array(Id))
// DataVariant: foundation: Type.Optional(Foundation)
```

Validation on load (untrusted files):
- `fpp` on a block that isn't `kind: 'seam'`: dropped, reported.
- Section members that aren't the block's patches, or a patch in two sections: dropped from all but
  the first, reported.
- `fpp.reference.image` resolved like fabric images (embedded `data`, or by `sha256` from the image
  store); missing image: the reference is kept, drawn as an empty frame with "picture missing".
- `fpp.palette` ids that aren't colors in the project: dropped.

Migrations: `migrations[14]` (rrq), block-file and library equivalents: identity (version bump only).

Published schemas: `public/schemas/rrq.v15.json` (npm run schema), `formats.json`.

Library template (`~/Code/rrquilts-library-template`): `tools/common.py` `FORMATS` rrqlib 10,
rrqbl 6; validate accepts `fpp`; our library repos upgraded with `tools/upgrade.py`.

## Sharing

- `.rrqbl` export of an FPP block with a reference: asks "Include the reference picture?"; without,
  `fpp.reference` is omitted.
- Add to My library: the same question.
- Pack build: `fpp.reference` omitted unless "Include reference pictures" is ticked.
- Tags/annotations as today (packs and `.rrqbl` drop tags).

## Fixtures (at release)

`test/fixtures/formats/project-v15.rrq` and `demo-v15.rrq` with an FPP block (reference picture,
sections with painted members, an FPP data block); `export-import.spec.ts` extras `withV15`.
