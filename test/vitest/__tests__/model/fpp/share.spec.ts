import { describe, expect, it } from 'vitest';
import { withoutReference } from '@/composables/fpp-share';
import { newBlock } from '@/editor/block-ops';
import type { Block } from '@/model/schema/block';

describe('sharing an FPP block without its picture (spec 056)', () => {
  it('keeps where the picture sat, without the image or its name', () => {
    const frame = { x: -0.1, y: 0.05, w: 1.2, h: 0.9 };
    const b = {
      ...newBlock('F', [10, 10], 'in'),
      fpp: {
        palette: ['c1'],
        reference: {
          image: { sha256: 'a'.repeat(64), type: 'image/webp', width: 800, height: 600 },
          source: { name: 'IMG_0042.jpg', width: 4000, height: 3000 },
          frame,
        },
      },
    } as Block;
    const out = withoutReference(b);
    expect(out.kind === 'seam' && out.fpp).toEqual({
      palette: ['c1'],
      placed: { width: 4000, height: 3000, frame },
    });
    expect(JSON.stringify(out)).not.toContain('IMG_0042');
  });
});
