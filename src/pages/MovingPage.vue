<template>
  <!-- The moving build's only screen (spec 053 User Story 2): shown at the old address when this
       browser still keeps its data there; otherwise the quilter goes straight on. -->
  <div class="moving q-pa-lg">
    <div v-if="!inv" class="text-center q-mt-xl"><q-spinner size="32px" /></div>
    <template v-else>
      <h1 class="text-h5 q-mt-none">RRQuilts is now Prunus Quilts</h1>
      <p>
        <strong
          >Prunus Quilts is at <a :href="MOVE_TO">{{ host }}</a
          >.</strong
        >
        Your work saved in files is fine where it is. What this browser keeps for RRQuilts at this
        old address doesn't come along on its own: bring it with you here.
      </p>

      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="text-subtitle1">Data stored here</div>
          <ul class="q-my-sm">
            <li v-if="inv.drafts.length">
              {{ plural(inv.drafts.length, 'project draft') }}:
              {{ inv.drafts.map((d) => d.name).join(', ') }}
            </li>
            <li v-if="inv.mine">{{ plural(inv.mine, 'item') }} in My library</li>
            <li v-if="inv.packs">{{ plural(inv.packs, 'library pack') }}</li>
            <li v-if="inv.images">{{ plural(inv.images, 'fabric or reference picture') }}</li>
            <li v-if="inv.pending">
              data quilt entries waiting for {{ plural(inv.pending, 'project') }}
            </li>
            <li v-if="inv.settings">your settings</li>
            <li v-if="inv.recent.length">{{ plural(inv.recent.length, 'recent file') }}</li>
          </ul>
        </q-card-section>
      </q-card>

      <template v-if="phase === 'moved'">
        <q-banner rounded class="bg-positive text-white q-mb-md">
          Your data is at the new address.
          <span v-if="moved">{{ summary(moved) }}</span>
        </q-banner>
        <div class="row q-gutter-sm q-mb-lg">
          <q-btn color="primary" :href="dest" label="Continue to the new address" />
          <q-btn outline icon="download" label="Download my data" @click="downloadAll" />
          <q-btn outline label="Clear the data here" @click="clearHere" />
        </div>
      </template>
      <template v-else>
        <div class="row q-gutter-sm q-mb-sm">
          <q-btn
            color="primary"
            icon="local_shipping"
            label="Move my data"
            :loading="phase === 'moving'"
            :disable="phase === 'moving'"
            @click="move"
          />
          <q-btn outline icon="download" label="Download my data" @click="downloadAll" />
          <q-btn flat label="Continue without moving" @click="leave" />
        </div>
        <p v-if="phase === 'moving'" class="text-caption">
          <template v-if="choosing">
            Some of it is at the new address already: choose what to keep in the new window.
          </template>
          <template v-else>Sending… {{ sent }} of {{ total }}. Keep both windows open.</template>
        </p>
        <q-banner v-if="error" rounded class="bg-negative text-white q-mb-md">
          {{ error }}
        </q-banner>
        <p class="text-caption">
          Move my data opens the new address in a new window and copies everything listed above into
          it; what's there already stays. Download my data saves it as files to open at the new
          address instead: your library backup (restore it in Libraries), your settings (import them
          in Settings) and each project draft.
        </p>
      </template>

      <template v-if="inv.recent.length">
        <div class="text-subtitle1 q-mt-lg">Recent files</div>
        <p class="text-caption">
          The new address can't reopen files from this list by itself. Download them here (your
          browser asks to read each one), or open them from where they are at the new address. Files
          read here also go along with Move my data.
        </p>
        <q-list bordered separator class="q-mb-sm">
          <q-item v-for="r in inv.recent" :key="r.id">
            <q-item-section>
              <q-item-label>{{ r.name }}</q-item-label>
              <q-item-label caption>{{ fileState(r) }}</q-item-label>
            </q-item-section>
            <q-item-section v-if="r.handle" side>
              <q-btn flat dense icon="download" label="Download" @click="downloadOne(r)" />
            </q-item-section>
          </q-item>
        </q-list>
        <q-btn
          v-if="inv.recent.some((r) => r.handle)"
          outline
          icon="folder_zip"
          label="Download all"
          @click="downloadRecent"
        />
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import {
  MOVE_TO,
  destination,
  handOff,
  hasData,
  linkOf,
  inventory,
  records,
  type Inventory,
  type Received,
} from '@/storage/move';
import type { RecentEntry } from '@/storage/recent';
import { draftDoc, draftText } from '@/storage/drafts';
import { prepareForSave } from '@/storage/fabric-files';
import { writeLibraryZip } from '@/storage/library-zip';
import { loadLibraries } from '@/storage/libraries';
import { download, ensurePermission, fileNameFor } from '@/storage/files';
import { DEMOS } from '@/storage/demo';
import { backupDoc, serializeLibrary } from '@/model/library-file';
import { emptyPersonal } from '@/model/library';
import { serializeProject } from '@/model/io';
import { writeZip, type ZipEntry } from '@/model/zip';
import { loadSettings, toConf } from '@/settings/settings';

const APP = import.meta.env.APP_VERSION;
const $q = useQuasar();
const inv = ref<Inventory | null>(null);
const phase = ref<'idle' | 'moving' | 'moved'>('idle');
const error = ref('');
const sent = ref(0);
const choosing = ref(false);
const moved = ref<Received | null>(null);
const host = new URL(MOVE_TO).host;
const dest = destination(location);
/** Recent files read so far (name → text), sent along with the move. */
const read = reactive(new Map<string, string>());
const missing = reactive(new Set<string>());

const total = computed(() => {
  const i = inv.value;
  return i
    ? 1 + (i.mine || i.packs ? 1 + i.packs : 0) + i.drafts.length + i.pending + read.size + i.images
    : 0;
});

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

function summary(g: Received) {
  const parts = [
    g.libraryItems && plural(g.libraryItems, 'library item'),
    g.packs && plural(g.packs, 'pack'),
    g.drafts && plural(g.drafts, 'draft'),
    g.files && plural(g.files, 'recent file'),
    g.images && plural(g.images, 'picture'),
    g.settings === 'taken' && 'your settings',
  ].filter(Boolean);
  return parts.length ? `Added there: ${parts.join(', ')}.` : 'It already had all of it.';
}

onMounted(async () => {
  const i = await inventory();
  // Nothing kept here: straight on to the same page at the new address.
  if (!hasData(i)) return location.replace(dest);
  inv.value = i;
  const link = linkOf(dest, DEMOS);
  if (link)
    $q.dialog({
      title: 'This is a link into Prunus Quilts',
      message: `${link} Follow it now, or move your data first and then follow it? Your data stays here either way until you clear it.`,
      persistent: true,
      cancel: { label: 'Move my data first', flat: true },
      ok: { label: 'Follow the link now', color: 'primary' },
    }).onOk(() => location.assign(dest));
});

function fileState(r: RecentEntry) {
  if (read.has(r.id)) return 'Read: goes along with the move';
  if (missing.has(r.id)) return 'Not found: open it from where it is now';
  return r.handle ? '' : 'Open it from where it is now';
}

async function readFile(r: RecentEntry): Promise<string | null> {
  if (read.has(r.id)) return read.get(r.id)!;
  if (!r.handle) return null;
  try {
    if (!(await ensurePermission(r.handle, 'read'))) return null;
    const text = await (await r.handle.getFile()).text();
    read.set(r.id, text);
    return text;
  } catch {
    missing.add(r.id); // moved, renamed or deleted since
    return null;
  }
}

async function downloadOne(r: RecentEntry) {
  const text = await readFile(r);
  if (text !== null) download(r.name, text, 'rrq');
}

const enc = (s: string) => new TextEncoder().encode(s);

async function downloadRecent() {
  const entries: ZipEntry[] = [];
  for (const r of inv.value?.recent ?? []) {
    const text = await readFile(r);
    if (text !== null) entries.push({ name: fileNameFor(r.name, 'rrq'), bytes: enc(text) });
  }
  if (entries.length) download('Prunus Quilts recent files', writeZip(entries), 'zip');
}

/** Everything as files: library backup, settings, drafts (and recent files read so far). */
async function downloadAll() {
  const entries: ZipEntry[] = [];
  const libs = await loadLibraries();
  if (libs.mine || libs.packs.length) {
    const doc = backupDoc(libs.mine ?? emptyPersonal(''), libs.packs, { mine: true, packs: true });
    const zip = await writeLibraryZip(doc, (d) => serializeLibrary(d, APP));
    entries.push({ name: 'My library.pdqlib', bytes: zip ?? enc(serializeLibrary(doc, APP)) });
  }
  if (inv.value?.settings)
    entries.push({
      name: 'Settings.pdqconf',
      bytes: enc(JSON.stringify(toConf(loadSettings(), APP), null, 2)),
    });
  const size = loadSettings().saveSize;
  for (const d of inv.value?.drafts ?? []) {
    let text: string;
    try {
      text = serializeProject(await prepareForSave((await draftDoc(d)).doc, size));
    } catch {
      text = draftText(d); // can't be read here: as stored, to repair by hand
    }
    entries.push({ name: `Drafts/${fileNameFor(d.name, 'rrq')}`, bytes: enc(text) });
  }
  for (const r of inv.value?.recent ?? [])
    if (read.has(r.id))
      entries.push({
        name: `Recent files/${fileNameFor(r.name, 'rrq')}`,
        bytes: enc(read.get(r.id)!),
      });
  download('Prunus Quilts data', writeZip(entries), 'zip');
}

async function move() {
  error.value = '';
  // Opened straight from the click, so pop-up blockers allow it; it must keep its opener.
  const w = window.open(new URL('move-in', MOVE_TO).href, 'rrquilts-move');
  if (!w) {
    error.value = 'Your browser blocked the new window. Allow pop-ups for this site and try again.';
    return;
  }
  phase.value = 'moving';
  sent.value = 0;
  const files = (inv.value?.recent ?? []).flatMap((r) =>
    read.has(r.id) ? [{ name: r.name, text: read.get(r.id)! }] : [],
  );
  try {
    choosing.value = false;
    moved.value = await handOff(
      w,
      new URL(MOVE_TO).origin,
      () => records(files),
      dest,
      (n) => {
        sent.value = n;
        choosing.value = false;
      },
      undefined,
      () => (choosing.value = true),
    );
    phase.value = 'moved';
  } catch (e) {
    phase.value = 'idle';
    error.value = `The move didn't finish: ${e instanceof Error ? e.message : String(e)} Nothing here was changed; try again, or download your data.`;
  }
}

function leave() {
  $q.dialog({
    title: 'Leave your data here?',
    message:
      "What's listed here stays at this old address and won't be at the new one. You can come back here to move it later.",
    cancel: { label: 'Stay', flat: true },
    ok: { label: 'Continue without it', color: 'primary' },
  }).onOk(() => location.assign(dest));
}

function clearHere() {
  $q.dialog({
    title: 'Clear the data here?',
    message:
      'This removes what RRQuilts kept in this browser at the old address. The copy at the new address stays. Next time this address sends you straight on.',
    cancel: { label: 'Keep it', flat: true },
    ok: { label: 'Clear', color: 'negative' },
  }).onOk(() => {
    try {
      for (const k of Object.keys(localStorage))
        if (k.startsWith('rrq.')) localStorage.removeItem(k);
    } catch {
      // blocked: nothing to clear
    }
    const r = indexedDB.deleteDatabase('rrquilts');
    r.onsuccess = r.onerror = r.onblocked = () => location.replace(dest);
  });
}
</script>

<style scoped>
.moving {
  max-width: 720px;
  margin: 0 auto;
}
</style>
