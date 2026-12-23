<template>
  <div class="fit" @dragover.prevent @drop.prevent="onDrop">
    <!-- The moving build (old address, spec 053) shows only its moving page. -->
    <MovingPage v-if="MOVING" />
    <MainLayout v-else />
    <VersionDialog />
    <UpdateDialog />
    <!-- "View grayscale": each color becomes the gray of the same luminance (Rec. 709 weights in
         linear light), so equal grays mean equal values. CSS grayscale() mixes gamma-encoded
         values and makes saturated blues and reds read too dark. -->
    <svg width="0" height="0" style="position: absolute" aria-hidden="true">
      <filter id="rrq-gray" color-interpolation-filters="linearRGB">
        <feColorMatrix
          type="matrix"
          values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"
        />
      </filter>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import MainLayout from '@/layouts/MainLayout.vue';
import { MOVING } from '@/storage/move';
import { isProjectFile } from '@/storage/files';
import VersionDialog from '@/components/VersionDialog.vue';
import UpdateDialog from '@/components/UpdateDialog.vue';
import { useOpenProject } from '@/composables/open-project';
import { useProjectStore } from '@/stores/project';

const MovingPage = defineAsyncComponent(() => import('@/pages/MovingPage.vue'));
const project = useProjectStore();
const { openWith } = useOpenProject();

/** Drop a .pdq file anywhere to open it. */
async function onDrop(e: DragEvent) {
  const item = [...(e.dataTransfer?.items ?? [])].find((i) => i.kind === 'file');
  const file = item?.getAsFile();
  if (!file || !isProjectFile(file.name)) return;
  // Chrome/Edge give a file handle so saves go back to the same file.
  const handle = (await (
    item as DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> }
  )
    .getAsFileSystemHandle?.()
    .catch(() => null)) as FileSystemFileHandle | null | undefined;
  await openWith(() => project.openFile({ file, ...(handle?.kind === 'file' ? { handle } : {}) }));
}
</script>
