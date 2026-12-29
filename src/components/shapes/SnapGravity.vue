<template>
  <!-- How strongly the shape's middle snaps to the layout's points (owner, 2026-12-25: weaker, with
       a slider to find a good value). Shared by Designs C and D; kept in this browser. -->
  <div class="row items-center no-wrap" style="gap: 12px; max-width: 440px">
    <div class="text-caption" style="white-space: nowrap; min-width: 128px">
      Snap gravity: {{ snapReach ? `${snapReach} px` : 'off' }}
    </div>
    <q-slider v-model="snapReach" :min="0" :max="40" :step="1" dense label />
  </div>
</template>

<script setup lang="ts">
import { snapReach } from './usePlacement';
</script>
