import { afterEach, describe, expect, it, vi } from 'vitest';
import { download, fileNameFor, pickSaveHandle, supportsFileAccess } from '@/storage/files';

afterEach(() => {
  vi.restoreAllMocks();
  delete window.showSaveFilePicker;
  delete window.showOpenFilePicker;
});

describe('file saving', () => {
  it('makes safe file names', () => {
    expect(fileNameFor('Mom: "Star" quilt')).toBe('Mom Star quilt.pdq');
    expect(fileNameFor('  ')).toBe('Untitled.pdq');
    expect(fileNameFor('Spring / Summer - Neon?', 'png')).toBe('Spring Summer - Neon.png');
    expect(fileNameFor('Tab\there\u0000 ok...  ', 'png')).toBe('Tab here ok.png');
    expect(fileNameFor('con', 'png')).toBe('con_.png');
    expect(fileNameFor('<>|*', 'png')).toBe('Untitled.png');
    const long = fileNameFor('🧵'.repeat(100), 'png');
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(204);
    expect(long).toBe(`${'🧵'.repeat(50)}.png`);
  });

  it('falls back to downloading <name>.pdq', () => {
    expect(supportsFileAccess()).toBe(false);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    let blob: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
      blob = b as Blob;
      return 'blob:x';
    });
    download('Sampler', '{"format":"rrq"}');
    expect(click).toHaveBeenCalledOnce();
    const anchor = click.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('Sampler.pdq');
    expect(blob?.size).toBe(16);
  });

  it('asks where to save (name-only type label); cancel returns null', async () => {
    const handle = {} as FileSystemFileHandle;
    window.showSaveFilePicker = vi.fn(() => Promise.resolve(handle));
    expect(await pickSaveHandle('Sampler')).toBe(handle);
    expect(window.showSaveFilePicker).toHaveBeenCalledWith(
      expect.objectContaining({
        suggestedName: 'Sampler.pdq',
        types: [
          {
            description: 'Prunus Quilts project file',
            accept: { 'application/json': ['.pdq', '.rrq'] },
          },
        ],
      }),
    );

    window.showSaveFilePicker = vi.fn(() =>
      Promise.reject(new DOMException('cancel', 'AbortError')),
    );
    expect(await pickSaveHandle('Sampler')).toBeNull();
  });
});

describe('file endings since the rename', () => {
  it('saves as .pdq…, and knows .rrq… files too', async () => {
    const { saveExt, isProjectFile, fileNameFor } = await import('@/storage/files');
    expect(
      ['rrq', 'rrqbl', 'rrqplt', 'rrqepp', 'rrqlib', 'rrqconf', 'png', 'zip'].map(saveExt),
    ).toEqual(['pdq', 'pdqbl', 'pdqplt', 'pdqepp', 'pdqlib', 'pdqconf', 'png', 'zip']);
    expect(fileNameFor('Quilt', 'rrqlib')).toBe('Quilt.pdqlib');
    expect(['a.pdq', 'B.RRQ', 'c.rrqbl', 'd.json'].map(isProjectFile)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
