// What project format v16 added (0.11.1), for the v16 demo and the format samples: FPP carve lines
// (`block.carve`: the rest are detail lines), a turned FPP reference picture (`rotate`, here on
// `fpp.placed` as the block is shared without its picture), block print sizes (`block.printSizes`)
// and template turns on a page grid (`poster.turns`). The block is v15's flying geese with the
// middle line carved, set in a Straight Set quilt, "FPP Carve Lines".
import { produce } from 'immer';
import { fillQuilt, type Kit } from '@/dev/fill-quilt';
import { syncDraft } from '@/model/library-items';
import { generateFor } from '@/model/layout/slots';
import { createQuilt } from '@/model/new-quilt';
import { FPP_CARVE_ID, fppCarved } from '@/dev/fpp-samples';
import type { RrqDoc } from '@/model/schema/project';

export { FPP_CARVE_ID, fppCarved };

export function addV16(doc0: RrqDoc, kit: Kit): RrqDoc {
  const colors = kit.colors.length >= 2 ? kit.colors : doc0.project.palette.colors.map((c) => c.id);
  const block = fppCarved(colors, doc0.units);
  const q = createQuilt(
    'FPP Carve Lines',
    {
      style: 'straight-set',
      cols: 2,
      rows: 2,
      block: [6, 6],
      sash: [0, 0],
      sashBorder: false,
    },
    [],
  );
  let doc = produce(doc0, (d) => {
    d.project.blocks.push(block);
    d.project.quilts.push(q);
  });
  doc = fillQuilt(doc, q.id, kit) as RrqDoc;
  const spaces = generateFor(doc.project.quilts.find((x) => x.id === q.id)!).slots.filter((s) =>
    s.id.startsWith('b:'),
  );
  doc = produce(doc, (d) => {
    const quilt = d.project.quilts.find((x) => x.id === q.id)!;
    quilt.colorings.fppcarve = { fills: {}, base: block.colorings[0]!.id };
    spaces.forEach((s, i) => {
      quilt.layers[0].slots[s.id] = {
        block: FPP_CARVE_ID,
        coloring: 'fppcarve',
        rotation: i % 2 ? 90 : 0,
        flip: false,
      };
    });
    quilt.poster = {
      join: 'overlap',
      overlap: 0.5,
      shade: true,
      trim: true,
      marks: ['crosshair'],
      labels: true,
      scale: true,
      offsets: {},
      turns: { sa: 270 },
    };
  });
  return produce(doc, (d) => void syncDraft(d, kit.lookup));
}
