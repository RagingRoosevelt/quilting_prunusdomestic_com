// Quasar config: https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseChangelog } from './src/model/changelog';

// Base path the site is served under (GitHub Pages project site by default).
const base = process.env.RRQ_BASE || '/';
// GitHub Pages custom domain, written to docs/CNAME (empty RRQ_DOMAIN = none, e.g. for a fork).
const domain = process.env.RRQ_DOMAIN ?? 'quilting.prunusdomestic.com';
const poll = process.env.RRQ_POLL === '1';
// The moving build (spec 053): this app in moving mode, built for the old address with RRQ_MOVING=1.
const moving = process.env.RRQ_MOVING === '1';
// The new address, and the old addresses it takes data from (overridable to test locally).
const moveTo = process.env.RRQ_MOVE_TO || 'https://quilting.prunusdomestic.com/';
const moveFrom =
  process.env.RRQ_MOVE_FROM || 'https://theodorelindsey.io,https://ragingroosevelt.github.io';
const distDir = process.env.RRQ_DIST || 'docs';
// Written into saved files as the app version (import.meta.env.APP_VERSION).
const appVersion = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string })
  .version;

/**
 * The build under test, for the dev-only Tests checklist: the version, plus the commit when it isn't
 * the release's own tag (0.4.0+7ed7f8d). Read from .git directly (the container has no git);
 * anything unreadable gives the plain version.
 */
function devBuild(): string {
  try {
    const git = (f: string) => readFileSync(join('.git', f), 'utf8').trim();
    const ref = (name: string) => {
      try {
        return git(name);
      } catch {
        const line = git('packed-refs')
          .split('\n')
          .find((l) => l.endsWith(` ${name}`));
        return line?.split(' ')[0] ?? '';
      }
    };
    const head = git('HEAD');
    const sha = head.startsWith('ref: ') ? ref(head.slice(5)) : head;
    if (!sha) return appVersion;
    const tag = ref(`refs/tags/v${appVersion}`);
    return tag === sha ? appVersion : `${appVersion}+${sha.slice(0, 7)}`;
  } catch {
    return appVersion;
  }
}

export default defineConfig(() => ({
  boot: ['settings', 'dialogs'],
  css: ['app.css'],
  // Fonts/icons are bundled locally, so they work offline.
  extras: ['roboto-font', 'material-icons'],

  build: {
    target: { browser: ['es2022', 'firefox115', 'chrome115', 'safari16'], node: 'node24' },
    typescript: { strict: true, vueShim: true },
    vueRouterMode: 'history',
    publicPath: base,
    distDir,
    sourcemap: false,
    defineEnv: {
      APP_VERSION: appVersion,
      MOVING: moving ? '1' : '',
      MOVE_TO: moveTo,
      MOVE_FROM: moveFrom,
    },
    vitePlugins: [
      [
        'vite-plugin-checker',
        {
          vueTsc: true,
          eslint: {
            lintCommand: 'eslint -c ./eslint.config.js "./src*/**/*.{ts,js,mjs,cjs,vue}"',
            useFlatConfig: true,
            // Only what it lints: watching the whole repository runs out of file watchers.
            watchPath: ['./src', './src-pwa'],
          },
        },
        { server: false },
      ],
    ],
    extendViteConf(viteConf) {
      // Dev server only: the Tests checklist asks which build it's testing (fresh each time, so it
      // follows new commits without a restart). Not part of any build.
      viteConf.plugins = [
        ...(viteConf.plugins ?? []),
        {
          name: 'rrq-dev-build',
          apply: 'serve',
          configureServer(server) {
            server.middlewares.use(`${base}__dev/build`, (_req, res) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ version: appVersion, build: devBuild() }));
            });
          },
        },
      ];
      viteConf.server = {
        ...viteConf.server,
        watch: {
          // Large non-source folders would exhaust file watchers.
          ignored: [
            '**/.cache/**',
            '**/docs/**',
            '**/reference/**',
            '**/fabric_collections/**',
            '**/libraries/**',
            '**/specs/**',
            '**/.specify/**',
            // Claude Code's worktrees (whole checkouts, with build output) and settings.
            '**/.claude/**',
          ],
          // Container bind mounts on some hosts miss file events; RRQ_POLL=1 forces polling.
          ...(poll ? { usePolling: true, interval: 300 } : {}),
        },
      };
    },
    // GitHub Pages: serve the app for unknown paths, and don't run Jekyll.
    afterBuild() {
      copyFileSync(join(distDir, 'index.html'), join(distDir, '404.html'));
      writeFileSync(join(distDir, '.nojekyll'), '');
      // Without it Pages drops the custom domain on the next deploy.
      if (domain) writeFileSync(join(distDir, 'CNAME'), `${domain}\n`);
      // What the update dialog shows (spec 054): fetched by the running app, never precached.
      const versions = parseChangelog(readFileSync('CHANGELOG.md', 'utf8'));
      writeFileSync(
        join(distDir, 'version.json'),
        JSON.stringify({ version: appVersion, versions }),
      );
    },
  },

  devServer: { open: false },

  framework: {
    config: { dark: 'auto' },
    plugins: ['Notify', 'Dark', 'Dialog'],
  },

  animations: [],

  pwa: {
    workboxMode: 'GenerateSW',
    // Never activate a new version until the user accepts the update prompt.
    extendPWAGenerateSWOptions(opts) {
      opts.skipWaiting = false;
      // The published schemas are for outside tools (the app never reads them), and version.json
      // must always come from the network (spec 054).
      opts.globIgnores = [
        ...(opts.globIgnores ?? []),
        'schemas/**',
        'version.json',
        'models/**',
        '**/*.wasm',
      ];
      // The FPP background remover (spec 056: its model and runtime, ~8 MB compressed) isn't in the
      // offline download: fetched the first time it's used, then kept for offline use.
      opts.runtimeCaching = [
        ...(opts.runtimeCaching ?? []),
        {
          urlPattern: ({ url }: { url: URL }) =>
            url.pathname.includes('/models/') || url.pathname.endsWith('.wasm'),
          handler: 'CacheFirst',
          options: { cacheName: 'rrq-models', expiration: { maxEntries: 6 } },
        },
      ];
      // Demo projects (public/demo, opened by /?open_demo=) work offline too.
      opts.globPatterns = [...(opts.globPatterns ?? []), 'demo/*.rrq'];
    },
    extendPWAManifestJson(json) {
      json.id = base;
      json.short_name = 'PD Quilts';
      json.start_url = base;
      json.scope = base;
    },
  },
}));
