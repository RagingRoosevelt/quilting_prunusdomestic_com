// Moving to the new address (spec 053). The old address serves a "moving build" of this app that
// reads the quilter's stored data there and hands it, record by record, to the new address over
// postMessage (User Stories 2 and 3). Both sides run this file: the moving build sends, the app at
// the new address receives and merges. Nothing here deletes data on the receiving side.
import { newId } from '@/model/ids';
import type { LibraryDoc } from '@/model/schema/library';
import { parseProject } from '@/model/io';
import { upgradeNotecards } from '@/model/tags';
import type { PendingData } from '@/model/data-pending';
import { STORAGE_KEY, parseConf } from '@/settings/settings';
import { readZip } from '@/model/zip';
import { parseLibrary } from '@/model/library-file';
import { isZip, readLibraryZip } from './library-zip';
import { idb } from './idb';
import { getDraft, putDraft, type Draft } from './drafts';
import { absorbImages } from './fabric-files';
import { loadLibraries, putMine, putPack } from './libraries';
import type { RecentEntry } from './recent';
import type { StoredImage } from './images';

/** This is the moving build (built with RRQ_MOVING=1). */
export const MOVING = import.meta.env.MOVING === '1';
/** The new address, ending in `/`. */
export const MOVE_TO = import.meta.env.MOVE_TO;
/** Origins of the moving build that the new address accepts data from. */
export const MOVE_FROM = import.meta.env.MOVE_FROM.split(',').filter(Boolean);

/** The same page at the new address: path (less the old base path), query and hash. */
export function destination(
  loc: { pathname: string; search: string; hash: string },
  base: string = import.meta.env.BASE_URL,
  to: string = MOVE_TO,
) {
  const p = loc.pathname;
  const rest = p.startsWith(base)
    ? p.slice(base.length)
    : p === base.slice(0, -1)
      ? ''
      : p.slice(1);
  return new URL(rest + loc.search + loc.hash, to).href;
}

/** localStorage keys this app owns (the Tests tab's own are left behind). */
const ownKey = (k: string) => k.startsWith('rrq.') && !k.startsWith('rrq.dev.');

function storedSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = k && ownKey(k) ? localStorage.getItem(k) : null;
      if (k && v !== null) out[k] = v;
    }
  } catch {
    // Storage blocked: nothing to move.
  }
  return out;
}

const count = async (s: Parameters<typeof idb.keys>[0]) =>
  (await idb.keys(s).catch(() => [] as string[])).length;

export interface Inventory {
  drafts: Draft[];
  recent: RecentEntry[];
  mine: number;
  packs: number;
  images: number;
  pending: number;
  settings: boolean;
}

/** What this browser keeps for the app at this address. */
export async function inventory(): Promise<Inventory> {
  const libs = await loadLibraries().catch(() => ({ mine: undefined, packs: [] }));
  return {
    drafts: await idb.getAll<Draft>('drafts').catch(() => []),
    recent: (await idb.getAll<RecentEntry>('recent').catch(() => [])).sort(
      (a, b) => b.openedAt - a.openedAt,
    ),
    mine: libs.mine?.items.length ?? 0,
    packs: libs.packs.length,
    images: await count('images'),
    pending: await count('pending'),
    settings: STORAGE_KEY in storedSettings(),
  };
}

export const hasData = (i: Inventory) =>
  !!(
    i.drafts.length ||
    i.recent.length ||
    i.mine ||
    i.packs ||
    i.images ||
    i.pending ||
    i.settings
  );

/** One piece of the hand-off. Each is structured-cloneable (it is what IndexedDB stores). */
export type MoveRecord =
  | { kind: 'settings'; value: Record<string, string> }
  | { kind: 'library'; value: { id: string; doc: LibraryDoc } }
  | { kind: 'draft'; value: Draft }
  | { kind: 'pending'; value: PendingData }
  | { kind: 'image'; value: StoredImage }
  /** A recent file's contents (its handle can't cross origins): arrives as a draft. */
  | { kind: 'file'; name: string; text: string };

/** Everything to hand over, pictures last and one at a time (they can be large). */
export async function* records(files: { name: string; text: string }[] = []) {
  yield { kind: 'settings', value: storedSettings() } satisfies MoveRecord;
  for (const value of await idb.getAll<{ id: string; doc: LibraryDoc }>('libraries'))
    yield { kind: 'library', value } satisfies MoveRecord;
  for (const value of await idb.getAll<Draft>('drafts'))
    yield { kind: 'draft', value } satisfies MoveRecord;
  for (const value of await idb.getAll<PendingData>('pending'))
    yield { kind: 'pending', value } satisfies MoveRecord;
  for (const f of files) yield { kind: 'file', ...f } satisfies MoveRecord;
  for (const id of await idb.keys('images')) {
    const value = await idb.get<StoredImage>('images', id);
    if (value) yield { kind: 'image', value } satisfies MoveRecord;
  }
}

export interface Received {
  settings: 'taken' | 'kept' | 'none';
  libraryItems: number;
  packs: number;
  drafts: number;
  files: number;
  pending: number;
  images: number;
  skipped: number;
}

/** What's at both addresses and differs, by name: the quilter picks what happens, per topic. */
export interface Conflicts {
  settings: boolean;
  drafts: string[];
  libraryItems: string[];
  packs: string[];
}

export interface Choices {
  settings: 'old' | 'here';
  /** `both`: the old address's arrives as a copy, named "(from the old address)". */
  drafts: 'both' | 'old' | 'here';
  /** `newer`: the higher revision of each, as Libraries › Restore merges (spec 011). */
  library: 'newer' | 'old' | 'here';
  packs: 'newer' | 'old' | 'here';
}

export const DEFAULT_CHOICES: Choices = {
  settings: 'old',
  drafts: 'both',
  library: 'newer',
  packs: 'newer',
};

export const hasConflicts = (c: Conflicts) =>
  c.settings || !!(c.drafts.length || c.libraryItems.length || c.packs.length);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const nameOf = (data: unknown) => {
  const d = data as { id?: string; notecard?: { name?: string }; name?: string };
  return d.notecard?.name ?? d.name ?? d.id ?? '';
};
type Item = LibraryDoc['items'][number];

async function sha256(bytes: ArrayBuffer) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The receiving side. Records come only from the moving build's own origin (checked by the page),
 * but are still checked before they're stored. What's only at the old address is stored as it
 * arrives; what's at both and differs waits for the quilter's choices (`finish`, then `apply`).
 * Nothing here is deleted.
 */
export function receiver() {
  const got: Received = {
    settings: 'none',
    libraryItems: 0,
    packs: 0,
    drafts: 0,
    files: 0,
    pending: 0,
    images: 0,
    skipped: 0,
  };
  const libraries: { id: string; doc: LibraryDoc }[] = [];
  /** Old values of settings keys this address also has, with a different value. */
  const settings: Record<string, string> = {};
  const drafts: { draft: Draft; file: boolean }[] = [];
  let plan: {
    mine: LibraryDoc | undefined;
    current: LibraryDoc | undefined;
    items: { old: Item; here: Item }[];
    added: Item[];
    packs: { old: LibraryDoc; here: LibraryDoc | undefined }[];
  } = { mine: undefined, current: undefined, items: [], added: [], packs: [] };

  async function draft(d: Draft, file: boolean) {
    const have = await getDraft(d.id);
    if (have && same(have.doc, d.doc)) return;
    if (have) return void drafts.push({ draft: d, file });
    await idb.put<Draft>('drafts', d);
    if (file) got.files++;
    else got.drafts++;
  }

  async function take(r: MoveRecord) {
    switch (r.kind) {
      case 'settings': {
        const here = storedSettings();
        for (const [k, v] of Object.entries(isObj(r.value) ? r.value : {})) {
          if (!ownKey(k) || typeof v !== 'string' || here[k] === v) continue;
          if (k in here) settings[k] = v;
          else {
            localStorage.setItem(k, v);
            if (k === STORAGE_KEY) got.settings = 'taken';
          }
        }
        return;
      }
      case 'library':
        if (isObj(r.value) && typeof r.value.id === 'string' && isObj(r.value.doc))
          libraries.push({ id: r.value.id, doc: upgradeNotecards(r.value.doc) });
        else got.skipped++;
        return;
      case 'draft': {
        const d = r.value;
        if (!isObj(d) || typeof d.id !== 'string' || !isObj(d.doc)) return void got.skipped++;
        return draft(d, false);
      }
      case 'pending': {
        const p = r.value;
        if (!isObj(p) || typeof p.id !== 'string' || !isObj(p.quilts)) return void got.skipped++;
        if (await idb.get('pending', p.id)) return;
        await idb.put<PendingData>('pending', p);
        got.pending++;
        return;
      }
      case 'image': {
        const i = r.value;
        if (!isObj(i) || !(i.bytes instanceof ArrayBuffer) || typeof i.type !== 'string')
          return void got.skipped++;
        // Stored under the hash of its bytes, as every image is: a mismatch is a damaged record.
        if ((await sha256(i.bytes)) !== i.id) return void got.skipped++;
        if (await idb.get('images', i.id)) return;
        await idb.put<StoredImage>('images', i);
        got.images++;
        return;
      }
      case 'file': {
        const p = await parseProject(r.text);
        if (!p.ok) return void got.skipped++;
        const doc = await absorbImages(p.doc);
        const d = {
          id: doc.project.id,
          name: doc.project.name,
          savedAt: Date.now(),
          dirty: true,
          doc,
        };
        return draft(d, true);
      }
    }
  }

  /** After the last record: what's at both addresses and differs. */
  async function finish(): Promise<Conflicts> {
    const mine = libraries.find((l) => l.id === 'mine')?.doc;
    const current = await loadLibraries();
    plan = { mine, current: current.mine, items: [], added: [], packs: [] };
    if (mine)
      for (const old of mine.items) {
        const here = current.mine?.items.find((h) => h.data.id === old.data.id);
        if (!here) plan.added.push(old);
        else if (!same(here, old)) plan.items.push({ old, here });
      }
    for (const l of libraries)
      if (l.id.startsWith('pack:')) {
        const here = current.packs.find((c) => c.id === l.doc.id);
        if (!here || !same(here, l.doc)) plan.packs.push({ old: l.doc, here });
      }
    return {
      settings: Object.keys(settings).length > 0,
      drafts: drafts.map((d) => d.draft.name),
      libraryItems: plan.items.map((i) => nameOf(i.old.data)),
      packs: plan.packs.filter((p) => p.here).map((p) => p.old.name),
    };
  }

  /** Store the rest as chosen. */
  async function apply(c: Choices = DEFAULT_CHOICES): Promise<Received> {
    if (Object.keys(settings).length) {
      if (c.settings === 'old') {
        for (const [k, v] of Object.entries(settings)) localStorage.setItem(k, v);
        got.settings = 'taken';
      } else if (got.settings === 'none') got.settings = 'kept';
    }
    for (const { draft: d, file } of drafts) {
      if (c.drafts === 'here') continue;
      const doc =
        c.drafts === 'old'
          ? d.doc
          : {
              ...d.doc,
              project: {
                ...d.doc.project,
                id: newId(),
                name: `${d.doc.project.name} (from the old address)`,
              },
            };
      await putDraft(doc, true, d.savedAt);
      if (file) got.files++;
      else got.drafts++;
    }
    const pick = (
      old: { revision?: number },
      here: { revision?: number },
      how: Choices['library'],
    ) => how === 'old' || (how === 'newer' && (old.revision ?? 1) > (here.revision ?? 1));
    if (plan.mine) {
      const swap = new Map(
        plan.items
          .filter((i) => pick(i.old.data, i.here.data, c.library))
          .map((i) => [i.old.data.id, i.old]),
      );
      const base = plan.current ?? { ...plan.mine, items: [], categories: [] };
      const cats = new Map(base.categories.map((x) => [x.id, x]));
      for (const x of plan.mine.categories) if (!cats.has(x.id)) cats.set(x.id, x);
      await putMine({
        ...base,
        items: [...base.items.map((i) => swap.get(i.data.id) ?? i), ...plan.added],
        categories: [...cats.values()],
      });
      got.libraryItems = plan.added.length + swap.size;
    }
    for (const p of plan.packs)
      if (!p.here || pick(p.old, p.here, c.packs)) {
        await putPack(p.old);
        got.packs++;
      }
    return got;
  }

  return { take, finish, apply, got };
}

/** Messages between the two windows. */
export type MoveMessage =
  | { rrqMove: 'ready' }
  | { rrqMove: 'record'; n: number; record: MoveRecord }
  | { rrqMove: 'done'; n: number; then: string }
  | { rrqMove: 'ack'; n: number }
  /** All arrived; the quilter is choosing what to do with what's at both addresses. */
  | { rrqMove: 'asking' }
  | { rrqMove: 'stored'; received: Received }
  | { rrqMove: 'failed'; error: string };

const isMove = (d: unknown): d is MoveMessage => isObj(d) && typeof d.rrqMove === 'string';

/**
 * The old address's side: send every record to the new address window `w`, one at a time, each
 * waiting for its ack. A "ready" from `w` starts the hand-off over from the first record: the
 * window was reloaded, and a repeat only fills gaps. It keeps answering after the move too, so a
 * reload there shows the summary again.
 */
export function handOff(
  w: Window,
  origin: string,
  items: () => AsyncIterable<MoveRecord>,
  then: string,
  progress: (sent: number) => void = () => {},
  timeoutMs = 60_000,
  asking: () => void = () => {},
): Promise<Received> {
  return new Promise((resolve, reject) => {
    let waiting: ((m: MoveMessage) => void) | null = null;
    let timer = 0;
    let run = 0;
    let finished = false;
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(
        () => stop(new Error('The new address stopped answering.')),
        timeoutMs,
      );
    };
    const closed = setInterval(() => {
      if (w.closed) stop(new Error('The new address was closed before the data arrived.'));
    }, 500);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== w || !isMove(e.data)) return;
      if (e.data.rrqMove === 'ready') return void send(++run);
      if (e.data.rrqMove === 'failed') return void (finished || stop(new Error(e.data.error)));
      if (e.data.rrqMove === 'asking') {
        if (finished) return;
        clearTimeout(timer); // the quilter takes the time they need; a closed window still ends it
        return asking();
      }
      waiting?.(e.data);
    };
    function stop(err?: Error, got?: Received) {
      clearInterval(closed);
      clearTimeout(timer);
      if (err) {
        removeEventListener('message', onMessage);
        reject(err);
      } else {
        finished = true;
        resolve(got!);
      }
    }
    const next = (want: MoveMessage['rrqMove'], n?: number) =>
      new Promise<MoveMessage>((ok) => {
        if (!finished) wait();
        waiting = (m) => {
          if (m.rrqMove !== want || ('n' in m && n !== undefined && m.n !== n)) return;
          waiting = null;
          ok(m);
        };
      });
    // A run left behind by a newer one waits forever on an ack that went to the newer one.
    async function send(me: number) {
      try {
        if (!finished) progress(0);
        let n = 0;
        for await (const record of items()) {
          if (me !== run) return;
          n++;
          const acked = next('ack', n);
          w.postMessage({ rrqMove: 'record', n, record } satisfies MoveMessage, origin);
          await acked;
          if (me === run && !finished) progress(n);
        }
        if (me !== run) return;
        const stored = next('stored'); // timed only until the new address asks or answers
        w.postMessage({ rrqMove: 'done', n, then } satisfies MoveMessage, origin);
        const m = await stored;
        if (me === run && m.rrqMove === 'stored' && !finished) stop(undefined, m.received);
      } catch (e) {
        if (me === run && !finished) stop(e instanceof Error ? e : new Error(String(e)));
      }
    }
    addEventListener('message', onMessage);
    wait(); // for the first "ready"
  });
}

/**
 * The new address's side: tell the opener (if it's the moving build) we're ready, take each record,
 * and report back. `then` is where the quilter was going, checked to be on this site. If the old
 * address goes quiet for `timeoutMs` (its tab closed, say), the move stops; what arrived stays.
 */
export function receive(
  on: {
    progress: (n: number) => void;
    done: (got: Received, then: string) => void;
    failed: (error: string) => void;
    /** What's at both addresses: resolves with the quilter's choices. */
    ask: (c: Conflicts) => Promise<Choices>;
  },
  timeoutMs = 60_000,
) {
  const opener = window.opener as Window | null;
  if (!opener) return () => {};
  const r = receiver();
  let chain = Promise.resolve();
  let over = false;
  let decided = false;
  let timer = 0;
  // Waiting time only: the clock stops while a piece is being stored.
  const arm = () => {
    clearTimeout(timer);
    timer = window.setTimeout(
      () => end('The old address stopped sending. Its tab may have been closed.'),
      timeoutMs,
    );
  };
  const end = (error?: string) => {
    over = true;
    clearTimeout(timer);
    removeEventListener('message', onMessage);
    if (error) on.failed(error);
  };
  const onMessage = (e: MessageEvent) => {
    if (over || !MOVE_FROM.includes(e.origin) || e.source !== opener || !isMove(e.data)) return;
    const m = e.data;
    const reply = (msg: MoveMessage) => opener.postMessage(msg, e.origin);
    clearTimeout(timer);
    // One at a time, in order: each is stored before the next is taken.
    chain = chain.then(async () => {
      if (over) return;
      try {
        // Pictures come last and are most of the move: ask before them, so the quilter
        // chooses at the start rather than after the long part.
        if (
          !decided &&
          (m.rrqMove === 'done' || (m.rrqMove === 'record' && m.record.kind === 'image'))
        ) {
          decided = true;
          const clash = await r.finish();
          let choices = DEFAULT_CHOICES;
          if (hasConflicts(clash)) {
            reply({ rrqMove: 'asking' });
            choices = await on.ask(clash);
          }
          await r.apply(choices);
        }
        if (m.rrqMove === 'record') {
          await r.take(m.record);
          on.progress(m.n);
          reply({ rrqMove: 'ack', n: m.n });
          arm();
        } else if (m.rrqMove === 'done') {
          const got = r.got;
          const then = new URL(m.then, location.href);
          reply({ rrqMove: 'stored', received: got });
          end();
          on.done(got, then.origin === location.origin ? then.href : location.origin + '/');
        }
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        reply({ rrqMove: 'failed', error });
        end(error);
      }
    });
  };
  addEventListener('message', onMessage);
  // The opener's origin isn't readable: say ready to each accepted one (others drop it).
  for (const o of MOVE_FROM) opener.postMessage({ rrqMove: 'ready' } satisfies MoveMessage, o);
  arm();
  return () => end();
}

/**
 * What a link into the app does, when the old address was opened through one (a demo, a gist, a
 * library to add, or any page but the start): said before following it. Null for the start page.
 */
export function linkOf(dest: string, demos: readonly { file: string; title: string }[] = []) {
  const u = new URL(dest);
  const q = u.searchParams;
  const demo = q.get('open_demo');
  if (demo) {
    const d = demos.find((x) => x.file === demo);
    return `It opens the ${d ? `${d.title} demo` : 'demo'}.`;
  }
  if (q.get('open_gist')) return 'It opens a project from a GitHub gist.';
  if (q.get('add')) return `It adds the library at ${q.get('add')}.`;
  if (u.pathname.replace(/\/+$/, '') === new URL(MOVE_TO).pathname.replace(/\/+$/, '') && !q.size)
    return null;
  return 'It opens a page of the app.';
}

/**
 * Bring data (spec 053 User Story 3): the moving page's "Download my data" zip as move records, for
 * the same receiver. My library (a backup, with its packs; its pictures are stored as it's read),
 * the settings file and every project in it (drafts and recent files) are taken; anything that
 * can't be read is counted in `skipped`. Untrusted: each piece is parsed and checked as when opened.
 */
export async function zipRecords(bytes: Uint8Array<ArrayBuffer>) {
  const out: MoveRecord[] = [];
  let skipped = 0;
  const text = (b: Uint8Array) => new TextDecoder().decode(b);
  for (const e of await readZip(bytes)) {
    const name = e.name.toLowerCase();
    try {
      if (/\.(pdq|rrq)lib$/.test(name)) {
        const lib = isZip(e.bytes)
          ? (await readLibraryZip(e.bytes)).backup
          : (() => {
              const r = parseLibrary(text(e.bytes));
              return r.ok ? r.doc : undefined;
            })();
        if (!lib || lib.kind !== 'personal') {
          skipped++;
          continue;
        }
        const { packs = [], ...mine } = lib;
        out.push({ kind: 'library', value: { id: 'mine', doc: mine } });
        for (const doc of packs)
          out.push({ kind: 'library', value: { id: `pack:${doc.id}`, doc } });
      } else if (/\.(pdq|rrq)conf$/.test(name)) {
        const r = parseConf(text(e.bytes));
        if (!r.ok) skipped++;
        else out.push({ kind: 'settings', value: { [STORAGE_KEY]: JSON.stringify(r.settings) } });
      } else if (/\.(pdq|rrq)$/.test(name)) {
        out.push({ kind: 'file', name: e.name.replace(/^.*\//, ''), text: text(e.bytes) });
      }
    } catch {
      skipped++;
    }
  }
  return { records: out, skipped };
}
