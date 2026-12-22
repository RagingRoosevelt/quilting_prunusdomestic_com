import { describe, expect, it } from 'vitest';
import { createProject } from '@/model/new-project';
import { newBlock } from '@/editor/block-ops';
import { firstTab } from '@/model/project-tab';
import type { RrqDoc } from '@/model/schema/project';

const withBlocks = (blocks: RrqDoc['project']['blocks']): RrqDoc => {
  const d = createProject();
  return { ...d, project: { ...d.project, blocks } };
};

describe('firstTab', () => {
  it('opens a new project on Quilts', () => {
    expect(firstTab(createProject())).toBe('quilts');
  });
  it('opens on the first tab with own items: FPP when only FPP blocks', () => {
    const fpp = { ...newBlock('F', [10, 10], 'in'), fpp: {} };
    expect(firstTab(withBlocks([fpp]))).toBe('fpp');
    expect(firstTab(withBlocks([fpp, newBlock('S', [10, 10], 'in')]))).toBe('blocks');
  });
});
