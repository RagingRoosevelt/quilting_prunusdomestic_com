// What project format v15 added (0.11.0), for the v15 demo and the format samples: foundation paper
// piecing blocks (spec 056: `block.fpp`, `foundation` sections with sewing order and a painted
// member) and poster printing settings (spec 059: `block.poster`, `quilt.poster`). The FPP block is
// two flying geese in two sections, shared without its picture (`fpp.placed`), set in a Straight
// Set quilt, "FPP Blocks".
import { produce } from 'immer';
import { fillQuilt, type Kit } from '@/dev/fill-quilt';
import { syncDraft } from '@/model/library-items';
import { generateFor } from '@/model/layout/slots';
import { createQuilt } from '@/model/new-quilt';
import { FPP_BLOCK_ID, fppGeese } from '@/dev/fpp-samples';
import type { RrqDoc } from '@/model/schema/project';

export { FPP_BLOCK_ID, fppGeese };

export function addV15(doc0: RrqDoc, kit: Kit): RrqDoc {
  const colors = kit.colors.length >= 2 ? kit.colors : doc0.project.palette.colors.map((c) => c.id);
  const block = fppGeese(colors, doc0.units);
  const q = createQuilt(
    'FPP Blocks',
    { style: 'straight-set', cols: 3, rows: 3, block: [6, 6], sash: [1, 1], sashBorder: true },
    [{ style: 'long-horizontal', sides: [2, 2, 2, 2] }],
  );
  let doc = produce(doc0, (d) => {
    d.project.blocks.push(block);
    d.project.quilts.push(q);
  });
  doc = fillQuilt(doc, q.id, kit) as RrqDoc;
  // Every block space holds the FPP block, every third turned; the quilt keeps poster settings.
  const spaces = generateFor(doc.project.quilts.find((x) => x.id === q.id)!).slots.filter((s) =>
    s.id.startsWith('b:'),
  );
  doc = produce(doc, (d) => {
    const quilt = d.project.quilts.find((x) => x.id === q.id)!;
    // The quilt's coloring of it, following the block's.
    quilt.colorings.fppgeese = { fills: {}, base: block.colorings[0]!.id };
    spaces.forEach((s, i) => {
      quilt.layers[0].slots[s.id] = {
        block: FPP_BLOCK_ID,
        coloring: 'fppgeese',
        rotation: i % 3 === 2 ? 180 : 0,
        flip: false,
      };
    });
    quilt.poster = {
      join: 'trim',
      overlap: 0.5,
      shade: false,
      trim: true,
      marks: ['diamond'],
      labels: true,
      scale: true,
      offsets: {},
    };
  });
  return produce(doc, (d) => void syncDraft(d, kit.lookup));
}
