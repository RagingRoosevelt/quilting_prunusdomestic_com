<template>
  <ul>
    <li v-if="got.libraryItems">{{ plural(got.libraryItems, 'item') }} added to My library</li>
    <li v-if="got.packs">{{ plural(got.packs, 'library pack') }} added</li>
    <li v-if="got.drafts">{{ plural(got.drafts, 'project draft') }} (open them from Home)</li>
    <li v-if="got.files">
      {{ plural(got.files, 'project file') }} as unsaved drafts: save each to a file again
    </li>
    <li v-if="got.pending">data quilt entries for {{ plural(got.pending, 'project') }}</li>
    <li v-if="got.images">{{ plural(got.images, 'picture') }}</li>
    <li v-if="got.settings === 'taken'">your settings</li>
    <li v-if="got.settings === 'kept'">
      your settings here were kept (the old address's weren't brought over)
    </li>
    <li v-if="got.skipped">{{ plural(got.skipped, 'damaged piece') }} left behind</li>
    <li v-if="nothing">nothing new: this address already had it all</li>
  </ul>
</template>

<script setup lang="ts">
// What a move or Bring data added (spec 053).
import { computed } from 'vue';
import type { Received } from '@/storage/move';

const props = defineProps<{ got: Received }>();
const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const nothing = computed(() => {
  const g = props.got;
  return (
    !(g.libraryItems || g.packs || g.drafts || g.files || g.pending || g.images) &&
    g.settings !== 'taken'
  );
});
</script>
