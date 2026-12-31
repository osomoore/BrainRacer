import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin, UserConfig } from 'vite';
import { quizCruisersBuild } from './scripts/quizCruisersBuild';
import { runStoreBuildAudit } from './scripts/storeBuildAudit';
import { workshopNameHtml } from './shared/brand';

const page = (f: string) => fileURLToPath(new URL(f, import.meta.url));

/** Short git hash of the build (falls back to 'dev' outside a git checkout). Shown on the title screen. */
function gitHash(): string {
  try {
    const hash = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const dirty = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() !== '';
    return dirty ? `${hash}+` : hash;
  } catch {
    return 'dev';
  }
}

export default defineConfig(async ({ command, mode }): Promise<UserConfig> => {
  const storeBuild = mode === 'store';
  const quizCruisers = mode === 'quiz-cruisers';
  return ({
  base: './',
  appType: storeBuild || quizCruisers ? 'mpa' : 'spa',
  plugins: [{
    name: 'workshop-brand-html',
    transformIndexHtml(html) {
      return html.replaceAll('%WORKSHOP_NAME%', () => workshopNameHtml);
    },
  }, ...(storeBuild ? [{
    name: 'workshop-store-html',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const requestUrl = req.url ?? '/';
        const queryAt = requestUrl.indexOf('?');
        const pathname = queryAt < 0 ? requestUrl : requestUrl.slice(0, queryAt);
        const query = queryAt < 0 ? '' : requestUrl.slice(queryAt);
        if (pathname === '/' || pathname === '/index.html' || pathname === '/index') {
          req.url = `/workshop.html${query}`;
          next();
          return;
        }

        const pwaEndpoint = /\/(?:sw(?:-navigation)?\.js|manifest\.webmanifest|registerSW\.js|workbox-[^/]+\.js)$/i.test(pathname);
        const otherHtml = pathname.endsWith('.html') && pathname !== '/workshop.html';
        const extensionlessRoute = !pathname.includes('.') && !pathname.startsWith('/@');
        if (pwaEndpoint || otherHtml || extensionlessRoute) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        next();
      });
    },
    transformIndexHtml: {
      order: 'pre' as const,
      handler(html: string) {
      return html
        .replace(/<script\s+type="module"\s+src="\.\/apps\/workshop\/main\.ts"><\/script>/i, '<script type="module" src="./apps/workshop/mainStore.ts"></script>')
        .replace(/<meta\s+name="theme-color"[^>]*>\s*/i, '')
        .replace(/<meta\s+name="mobile-web-app-capable"[^>]*>\s*/i, '')
        .replace(/<meta\s+name="apple-mobile-web-app-capable"[^>]*>\s*/i, '')
        .replace(/<meta\s+name="apple-mobile-web-app-status-bar-style"[^>]*>\s*/i, '')
        .replace(/<link\s+rel="manifest"[^>]*>\s*/i, '')
        .replace(/<link\s+rel="apple-touch-icon"[^>]*>\s*/i, '')
        .replace('<title>%WORKSHOP_NAME% (Beta)</title>', '<title>%WORKSHOP_NAME%</title>');
      },
    },
    async writeBundle() { await runStoreBuildAudit(); },
  } satisfies Plugin] : quizCruisers ? [quizCruisersBuild()] : command === 'build' ? [
    (await import('vite-plugin-pwa')).VitePWA({
      strategies: 'generateSW',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false,
      workbox: {
        cacheId: 'brainracer', // Also used by sw-navigation.js to find the scoped precache.
        globPatterns: ['**/*'],
        globIgnores: ['**/*.map'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: null,
        importScripts: ['./sw-navigation.js'],
        inlineWorkboxRuntime: true,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ] : [])],
  cacheDir: quizCruisers ? '.vite-cache/quiz-cruisers' : storeBuild ? '.vite-cache/store' : '.vite-cache',
  // Ignore only this checkout's nested .worktrees: a glob would also match the root of a server started inside a worktree.
  server: {
    port: 5173,
    watch: { ignored: [page('./.worktrees/').replace(/\\/g, '/') + '**'] },
    headers: { 'Cache-Control': 'no-store' },
  },
  build: {
    chunkSizeWarningLimit: 4000,
    // Multi-page site: launcher + one page per game (all at the root, relative paths).
    outDir: quizCruisers ? 'dist-quiz-cruisers' : storeBuild ? 'dist-store' : 'dist',
    copyPublicDir: !storeBuild && !quizCruisers,
    ...(quizCruisers ? { target: 'chrome88' } : {}),
    ...(storeBuild ? { target: 'chrome87' } : {}),
    rolldownOptions: { input: quizCruisers ? { index: page('quiz-cruisers.html') } : storeBuild
      ? { index: page('workshop.html') }
      : { index: page('index.html'), racer: page('racer.html'), workshop: page('workshop.html'), world: page('world.html'), stunt: page('stunt.html'), garden: page('garden.html'), numberranch: page('numberranch.html'), horseSandbox: page('horse-sandbox.html') },
    },
  },
  define: {
    __QUIZ_CRUISERS__: JSON.stringify(quizCruisers),
    __BUILD_ID__: JSON.stringify(process.env.BRAINRACER_BUILD_ID || gitHash()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  test: {
    include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'apps/**/*.test.ts', 'scripts/**/*.test.ts', 'server/**/*.test.ts'],
    environment: 'node',
  },
  });
});
