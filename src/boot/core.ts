import { defineBoot } from '#q-app';
import { loadCore } from '@/model/core';

// Load the Rust core (WebAssembly, precached) before the app starts. If it can't load, the model
// keeps using its TypeScript versions.
export default defineBoot(async () => {
  try {
    await loadCore();
  } catch (e) {
    console.warn('Rust core not loaded; using TypeScript', e);
  }
});
