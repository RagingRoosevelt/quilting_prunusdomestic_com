# Native desktop app in Rust: evaluation

Date: 2026-12-08. Question: the most efficient way to keep a native desktop copy of RRQuilts in
Rust, with an easy path to move features web → desktop and desktop → web.

## What the codebase looks like today

| Part                                                                  | Files     | Lines | Depends on browser/Vue?                                                                                                |
| --------------------------------------------------------------------- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/model/` (formats, geometry, layout engine, print, EPP, FPP)      | 112       | 22.7k | No. Lint forbids Vue/Quasar/stores. Only `crypto.subtle` (hash), `DecompressionStream` (zip), `structuredClone`, Immer |
| `src/content/` (built-in blocks, shapes, palettes)                    | 20        | 19.3k | No. Pure data-building code                                                                                            |
| `src/render/` (Canvas 2D drawing, hit tests)                          | 17        | 2.4k  | Canvas 2D (`Path2D`), image decode                                                                                     |
| `src/editor/` (pure tap → doc actions, undo)                          | 10        | 1.6k  | Immer only                                                                                                             |
| `src/components/` + `src/pages/` + `src/composables/` + `src/stores/` | 144       | 45.4k | Vue, Quasar, Pinia                                                                                                     |
| `src/storage/` + `src/session/`                                       | 17        | 1.5k  | File System Access (7 files, core `storage/files.ts`), IndexedDB (one wrapper, `storage/idb.ts`), Web Locks            |
| Tests                                                                 | 118 specs |       | Vitest                                                                                                                 |

Other assets that matter for parity:

- `public/schemas/rrq.v<N>.json` etc.: a JSON Schema per format version, generated from TypeBox.
- `test/fixtures/formats/`: a sample per released format version, plus `demo-vN/` PNGs of how each
  release drew them; `__tests__/formats/export-import.spec.ts` round-trips every file kind.
- Three.js (3D EPP) and onnxruntime-web (FPP background removal) are the only heavy runtime deps.

So about half the code (model + content + editor, ~44k lines) is portable logic with no UI, and the
other half (~47k) is Vue/Quasar UI. Most features touch both halves.

## Options

### A. Tauri 2 shell around the existing web build

Rust app (window, menus, native file dialogs, file associations for `.rrq*`, auto-update,
installers) hosting the same `docs/` build in the OS webview. A small `storage/` backend switch
(`import.meta.env` / `window.__TAURI__`) uses Tauri's dialog + fs plugins instead of File System
Access; IndexedDB, Canvas, WebGL and WASM work as-is. Service worker is off in Tauri (files are local).

- Feature migration: **free in both directions**. One UI codebase, one model.
- Cost: about 1-2 weeks (adapter in `storage/files.ts` + `recent`/`known` handle storage, tab lock
  becomes one window lock, menus, packaging, CI for Linux/macOS/Windows).
- Rust content: the shell only, at first. Grows by moving hot paths into Rust (below).
- Risks: WebKitGTK on Linux is slower than Chromium for Canvas 2D and has had WebGL quirks; Safari
  WebKit on macOS lacks some APIs (none used in the model). Test 3D EPP and FPP there early.
- Not a "Rust UI". If the goal is Rust for its own sake rather than a desktop product, this alone
  does not meet it.

### B. Shared Rust core, compiled to WASM for the web and native for desktop; native Rust UI

New crate `rrq-core` owns the formats and logic. Web app calls it through `wasm-bindgen`; desktop
links it directly, with a Rust UI (egui, iced, Slint or Dioxus native).

- Feature migration: model features are written once (in Rust) and reach both apps; **every UI
  feature is written twice** (Vue + Rust UI). With UI at ~47k lines and most features mostly UI,
  that is the larger half of all future work done twice.
- Cost: port ~23k lines of model (months), then build a full native UI (months more). The content
  folder can be exported to JSON at build time instead of ported.
- Parity guard is cheap here because it already exists: generate Rust types from
  `public/schemas/rrq.vN.json` (`typify`), and make both implementations pass the same fixtures
  (`test/fixtures/formats/`, `export-import` round-trips, `demo-vN/` picture comparisons).
- Can be done gradually (strangler): port one module, swap the TS import for the WASM export, keep
  its Vitest specs as the parity test, repeat. The web app never breaks.
- Model specifics to plan for: Immer copy-on-write + frozen docs → plain owned structs and an undo
  log of snapshots or diffs; `crypto.subtle` → `sha2`; zip → `zip` crate; Canvas `Path2D` drawing
  (`render/`) → `tiny-skia` or `vello` (also rendering arcs and fabric image patterns).

### C. One Rust codebase for both (Dioxus or Leptos web + desktop)

Rewrite the whole app in Rust once; ship web (WASM) and desktop from it.

- Feature migration: free afterwards, like A.
- Cost: a full rewrite of ~90k lines with no working replacement until it is nearly done, then the
  Vue app is retired. Not a "parallel copy"; it is a replacement. Highest cost and risk.

### D. Native Rust UI running the TypeScript model in an embedded JS engine

Rust UI (egui etc.) calls the bundled model through `rquickjs` / `deno_core`.

- Shares the model with no port, but every call crosses a JSON boundary with whole documents,
  QuickJS is slow for the geometry (layout, FPP `propose`, cloth sim), and UI is still written twice.
  Only useful as a stopgap inside B. Not recommended.

### E. Independent Rust port

Two codebases, every feature hand-copied both ways. Worst for the stated goal.

## Comparison

|                          | Desktop available | Web → desktop feature | Desktop → web feature | Up-front cost         | Rust share             |
| ------------------------ | ----------------- | --------------------- | --------------------- | --------------------- | ---------------------- |
| A. Tauri shell           | weeks             | free                  | free                  | low                   | shell, then grows      |
| A + B core (recommended) | weeks             | free                  | free                  | low, then incremental | grows module by module |
| B. Rust core + native UI | months            | model free, UI twice  | model free, UI twice  | high                  | most                   |
| C. Rust rewrite for both | many months       | free after            | free after            | very high             | all                    |
| D. JS engine + Rust UI   | months            | model free, UI twice  | model free, UI twice  | medium                | UI only                |
| E. Separate port         | many months       | by hand               | by hand               | very high             | all                    |

## Recommendation

**A first, then the B core only, behind the existing UI.**

1. Ship the desktop app as a Tauri 2 shell over the current build (same repo, `src-tauri/`, a
   `make desktop` target in Docker). Native file dialogs, file associations, menus, updater. Every
   feature reaches both apps the day it is written.
2. Move logic into a `rrq-core` Rust crate where Rust pays: the CPU-heavy paths (layout `tile`/`clip`,
   FPP `sew`/`propose`/`hyper`, EPP `stuff`/`fold`, print packing, zip/hash). Compile it to WASM and
   call it from the same TS function signatures, so the web app and the Tauri app both use it and the
   Vitest specs keep checking it. Generate its types from the published JSON Schemas.
3. Only if a non-webview UI becomes a real requirement: by then the core is Rust, so a native UI
   (egui suits a canvas-heavy editor best) is the remaining cost, and the parity tests already exist.

Why: the expensive, fast-changing half of the app is UI. Any plan with two UIs doubles that work
forever; any plan with one UI and a shared core makes migration free in both directions, which is
the stated requirement. Tauri gets there in weeks and keeps every later step open.

## How a Rust core keeps the web app static

The core never runs on a server. It is compiled to WebAssembly, a file the browser downloads and
runs locally, like the JS bundle.

- Build: a separate Docker `rust` stage (pinned Rust + `wasm-bindgen-cli`) and `make wasm` emit
  `src/wasm/rrq_core_bg.wasm` + JS glue, committed like `docs/`, so the Node build image and CI need
  no Rust. Vite picks the `.wasm` up from the glue's `new URL(..., import.meta.url)` and writes it
  into `docs/assets/` with a content hash.
- Offline: Workbox precaches it with the rest of the app, no config change (verified). Raise
  `maximumFileSizeToCacheInBytes` only if the file passes 2 MiB.
- Calls: TS modules keep their signatures and forward to the WASM export, so callers don't change.
  Documents cross the boundary as JSON/`serde-wasm-bindgen`: keep calls coarse (one call per layout,
  not per point). Heavy calls go in a Web Worker so the UI doesn't freeze.
- Desktop (Tauri): the same `.wasm` runs in the webview, so both apps run identical code. Calling the
  crate natively through Tauri commands is optional and still local (in-process IPC, no network).
- Precedent: onnxruntime-web (FPP background removal, branch `fpp-bg-removal`) already ships a
  `.wasm` in this app the same way.

## Prototype: `clip.ts` in Rust (2026-12-08)

`rrq-core/` ports the straight-edged half of `model/layout/clip.ts` (`relation`, `clipPolygon`,
`clipByLine`, `clipConvex`). `clip.ts` forwards to it once loaded and keeps the TS as `*Ts` (the
reference and fallback). `src/boot/core.ts` awaits the load before the app starts;
`test/vitest/setup-file.ts` loads it for every test. Spec: `__tests__/model/rust-core.spec.ts`.

| Check                                                                      | Result                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------- |
| Native Rust tests (`cargo test`, the desktop's way in)                     | pass                                                  |
| Parity, 2,006 polygons (random + edge cases) and a 40 × 40 on-point layout | bit-identical to TS                                   |
| Whole suite with every test going through Rust                             | 1,329 pass                                            |
| `make lint` (ESLint, vue-tsc, Prettier)                                    | pass (generated `src/wasm/` ignored)                  |
| `.wasm` size (no `wasm-opt`)                                               | 32 KB                                                 |
| In `docs/` and the service worker precache list                            | yes, `assets/rrq_core_bg-<hash>.wasm`                 |
| nginx serves it                                                            | `application/wasm`, immutable cache                   |
| Reproducible: clean `make wasm` again, `make build` again                  | byte-identical                                        |
| Speed, single calls                                                        | Rust 1.2-2.8× faster (64-point clip 1.7 µs vs 4.9 µs) |
| Speed, `generateSlots` 40 × 40 on-point                                    | no gain (18.6 ms vs 17.6 ms)                          |

What it showed:

- The route works for a static site with no server and no change to hosting or CI.
- **Port whole hot paths, not leaf functions.** Clipping is a small part of a layout, and each call
  copies points across the boundary. A gain needs the whole `tile` (or FPP `propose`, EPP cloth sim)
  in Rust, with one call per layout.
- Porting traps are small but real: Rust's `signum(0.0)` is 1 where JS `Math.sign(0)` is 0; sums
  must keep JS's left-to-right order to stay bit-identical. Keeping the TS as the reference in a
  parity spec catches these.
- Loading is async but model functions are sync: a boot file plus a TS fallback handles it.
- Nothing yet checks that committed `src/wasm/` matches `rrq-core/` (a `make check` step could run
  `make wasm` and fail on a diff, like `docs/`). Not tried in a real browser yet: open `make serve`
  and see that the console has no "Rust core not loaded" warning.

## Desktop prototypes (2026-12-08)

Both build in Docker (`desktop` stage: Rust + WebKitGTK/GTK dev libraries) and run on the Linux host.

|                   | Tauri shell (`src-tauri/`)                                                    | egui demo (`native-demo/`)                                           |
| ----------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Build             | `make desktop` (runs `make build` first)                                      | `make native-demo`                                                   |
| Run               | `./src-tauri/target/release/rrquilts`                                         | `./native-demo/target/release/native-demo`                           |
| What it is        | The whole app from `docs/`, embedded, served at `tauri://localhost/RRQuilts/` | A window that clips a draggable star with `rrq-core` called natively |
| Rust code         | 30 lines: window + `save_as` (native save dialog)                             | 120 lines of UI                                                      |
| Web code changed  | `storage/files.ts` `download()`: native save in the desktop app               | none                                                                 |
| Build time (cold) | 1 min 20 s                                                                    | 31 s                                                                 |
| Host needs        | WebKitGTK 4.1, GTK 3 (present)                                                | GL, xkbcommon (present)                                              |

Smoke-tested on a virtual display: the Tauri app boots to the welcome wizard; the egui demo draws
the clipped outline.

Findings:

- Tauri: only one web function changed to make saving native. Opening uses the file input, which
  WebKitGTK shows as the GTK file chooser. File System Access isn't in WebKit, so Save is
  Save-a-copy each time (no overwrite of the open file) until the store gets a Tauri file handle.
- The service worker doesn't run on `tauri://` (not needed: the files are local).
- Not yet checked in WebKitGTK: whether the `.wasm` core loads (the boot falls back to TS silently),
  3D EPP (WebGL) and FPP background removal (onnxruntime). Release builds have no dev tools; a
  debug build (`cargo build` without `--release`) has them.
- egui: linking `rrq-core` natively needed nothing beyond a path dependency.
- Not tried: macOS/Windows builds (need those machines or CI runners), installers (`bundle.active`).

## Decision needed from the owner

- Is the goal a **desktop product** (native install, files, menus, offline, speed) or **a UI written
  in Rust** (no webview)? The first is met by step 1; the second needs step 3 and accepts writing UI
  features twice.

## Possible spikes (each a day or two, in this worktree)

- Tauri shell in Docker (Debian, WebKitGTK) opening and saving a `.rrq` through native dialogs; check
  3D EPP (WebGL) and FPP background removal (onnxruntime WASM) in WebKitGTK.
- `rrq-core` with types generated from the newest `rrq.vN.json` (via `typify`), parsing every
  `test/fixtures/formats/` sample, built to WASM and called from a Vitest spec.
- Port all of `model/layout/engine.ts` `tile` (one call per layout) and time it on the Extremes dev
  page, to see whether a coarse call gives the speed the leaf-function prototype didn't.
