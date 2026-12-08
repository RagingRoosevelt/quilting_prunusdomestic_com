// The Rust core (rrq-core/, built by `make wasm` into src/wasm/). Loading is async, model functions
// are sync: the app awaits `loadCore` at boot (src/boot/core.ts), tests call `loadCoreSync`. Until
// it's loaded, callers use their TypeScript versions.
import init, { initSync } from '../wasm/rrq_core';
import * as wasm from '../wasm/rrq_core';

let loaded = false;

export async function loadCore(): Promise<void> {
  await init();
  loaded = true;
}

export function loadCoreSync(bytes: BufferSource): void {
  initSync({ module: bytes });
  loaded = true;
}

/** Back to TypeScript (parity tests). */
export function unloadCore(): void {
  loaded = false;
}

export const core = (): typeof wasm | null => (loaded ? wasm : null);

export const flat = (pts: readonly (readonly [number, number])[]): Float64Array => {
  const out = new Float64Array(pts.length * 2);
  pts.forEach((p, i) => {
    out[2 * i] = p[0];
    out[2 * i + 1] = p[1];
  });
  return out;
};

export const points = (a: Float64Array): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < a.length; i += 2) out.push([a[i]!, a[i + 1]!]);
  return out;
};
