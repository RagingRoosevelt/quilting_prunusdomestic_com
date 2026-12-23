// Opening and saving our files. Uses the File System Access API where available (named file types
// in the dialogs; project save overwrites the same file); elsewhere a file input and a download.

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
interface PickerOptions {
  suggestedName?: string;
  types?: PickerType[];
  id?: string;
}
declare global {
  interface Window {
    showOpenFilePicker?: (o?: PickerOptions) => Promise<FileSystemFileHandle[]>;
    showSaveFilePicker?: (o?: PickerOptions) => Promise<FileSystemFileHandle>;
  }
  interface FileSystemHandle {
    queryPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
    requestPermission?: (d: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  }
}

/** Names shown for our file types in the browser's file dialogs. */
export const FILE_TYPES = {
  rrq: 'Prunus Quilts project file',
  rrqbl: 'Prunus Quilts block file',
  rrqplt: 'Prunus Quilts palette file',
  rrqepp: 'Prunus Quilts EPP shape or rosette file',
  rrqlib: 'Prunus Quilts library file',
  rrqconf: 'Prunus Quilts settings file',
  png: 'PNG image',
} as const;
export type FileExt = keyof typeof FILE_TYPES;

/**
 * The extension a file is saved with: ours are `.pdq…` since the rename to Prunus Quilts (owner,
 * 2026-12-23); `.rrq…` files still open everywhere. `ext` is the old name (the format's own).
 */
export const saveExt = (ext: string) => (ext.startsWith('rrq') ? `pdq${ext.slice(3)}` : ext);
/** Both endings a file of ours may have, the saved one first. */
const endings = (ext: string) => {
  const s = saveExt(ext);
  return s === ext ? [`.${ext}`] : [`.${s}`, `.${ext}`];
};
/** A project file by its name: `.pdq`, or `.rrq` from before the rename. */
export const isProjectFile = (name: string) => /\.(pdq|rrq)$/i.test(name);

// Names only: dialogs add the extension themselves where they show it.
const pickerType = (ext: FileExt): PickerType => ({
  description: FILE_TYPES[ext],
  accept: { [ext === 'png' ? 'image/png' : 'application/json']: endings(ext) },
});
/** Several types: all of them first (so every file shows), then each on its own, then JSON. */
const pickerTypes = (exts: FileExt[]): PickerType[] => [
  ...(exts.length > 1
    ? [
        {
          description: 'All Prunus Quilts files here',
          accept: { 'application/json': exts.flatMap(endings) },
        },
      ]
    : []),
  ...exts.map(pickerType),
  { description: 'JSON', accept: { 'application/json': ['.json'] } },
];
const TYPES = pickerTypes(['rrq']);

export const supportsFileAccess = () =>
  typeof window.showOpenFilePicker === 'function' &&
  typeof window.showSaveFilePicker === 'function';

/** Characters some file system refuses in a name (Windows refuses the most). */
const REFUSED = new Set('\\/:*?"<>|');

/** A file name every system can save (owner, 2026-11-25): refused and control characters
 *  stripped, spaces collapsed, at most 200 bytes, no trailing dots or spaces, never a Windows
 *  device name. */
export function fileNameFor(name: string, ext = 'rrq') {
  let base = Array.from(name.replace(/\s/g, ' '))
    .filter((c) => c >= ' ' && c !== '\x7f' && !REFUSED.has(c))
    .join('')
    .replace(/ +/g, ' ')
    .trim();
  const utf8 = new TextEncoder();
  while (utf8.encode(base).length > 200) base = Array.from(base).slice(0, -1).join('');
  base = base.replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base += '_';
  return `${base || 'Untitled'}.${saveExt(ext)}`;
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export interface Picked {
  file: File;
  handle?: FileSystemFileHandle;
}

/** Ask the user for a project file. Null when they cancel. */
export async function pickProject(): Promise<Picked | null> {
  if (supportsFileAccess()) {
    try {
      const [handle] = await window.showOpenFilePicker!({ types: TYPES, id: 'rrq' });
      return handle ? { file: await handle.getFile(), handle } : null;
    } catch (e) {
      if (isAbort(e)) return null;
      throw e;
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = [...endings('rrq'), '.json'].join(',');
    input.onchange = () => resolve(input.files?.[0] ? { file: input.files[0] } : null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** Ask the user for one of our files (named types where the browser shows them). */
export async function pickFile(exts: FileExt[]): Promise<File | null> {
  if (supportsFileAccess()) {
    try {
      const [handle] = await window.showOpenFilePicker!({ types: pickerTypes(exts), id: exts[0]! });
      return handle ? await handle.getFile() : null;
    } catch (e) {
      if (isAbort(e)) return null;
      throw e;
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = [...exts.flatMap(endings), '.json'].join(',');
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** Make sure we may read/write a remembered handle (prompts the user if needed). */
export async function ensurePermission(handle: FileSystemFileHandle, mode: 'read' | 'readwrite') {
  if ((await handle.queryPermission?.({ mode })) === 'granted') return true;
  return (await handle.requestPermission?.({ mode })) === 'granted';
}

export async function writeToHandle(
  handle: FileSystemFileHandle,
  text: string | Uint8Array<ArrayBuffer>,
) {
  const w = await handle.createWritable();
  await w.write(text);
  await w.close();
}

/** Ask where to save a project. Null when the user cancels. */
export async function pickSaveHandle(name: string): Promise<FileSystemFileHandle | null> {
  try {
    return await window.showSaveFilePicker!({
      suggestedName: fileNameFor(name),
      types: [pickerType('rrq')],
      id: 'rrq',
    });
  } catch (e) {
    if (isAbort(e)) return null;
    throw e;
  }
}

/** Export a file: a save dialog with the named type where supported, else a download. */
export async function exportFile(
  name: string,
  text: string | Uint8Array<ArrayBuffer>,
  ext: FileExt,
) {
  if (!supportsFileAccess()) return download(name, text, ext);
  try {
    const handle = await window.showSaveFilePicker!({
      suggestedName: fileNameFor(name, ext),
      types: [pickerType(ext)],
      id: ext,
    });
    await writeToHandle(handle, text);
  } catch (e) {
    if (!isAbort(e)) throw e;
  }
}

/** Fallback save: download a copy. */
export function download(name: string, text: string | Uint8Array<ArrayBuffer>, ext = 'rrq') {
  // Not application/json: Android browsers append ".json" to the name for that type.
  const type = ext === 'png' ? 'image/png' : 'application/octet-stream';
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileNameFor(name, ext);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
