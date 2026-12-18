// The demo quilts the shape prototypes cut (owner, 2026-12-18: demo quilts only).
import { parseProject } from '@/model/io';
import type { RrqDoc } from '@/model/schema/project';
import type { Quilt } from '@/model/schema/quilt';
import { demoText } from '@/storage/demo';

export interface DemoQuilt {
  key: string;
  label: string;
  doc: RrqDoc;
  quilt: Quilt;
}

let loading: Promise<DemoQuilt[]> | null = null;
/** Block and patch quilts from the block and temperature demos (EPP quilts left out). */
export function demoQuilts(): Promise<DemoQuilt[]> {
  return (loading ??= (async () => {
    const out: DemoQuilt[] = [];
    for (const file of ['block-quilts.rrq', 'temperature.rrq']) {
      const r = await parseProject(await demoText(file));
      if (!r.ok) continue;
      for (const q of r.doc.project.quilts)
        if (q.layout.style !== 'epp')
          out.push({ key: `${file}:${q.id}`, label: q.notecard.name, doc: r.doc, quilt: q });
    }
    return out;
  })());
}
