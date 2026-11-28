import { defineConfig } from '@playwright/test';

/** Strict static preview of the store build; does not build or modify it. */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'storeSmoke.spec.ts',
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5231',
    viewport: { width: 1920, height: 1080 },
    channel: 'msedge',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'npx vite preview --configLoader runner --mode store --host 127.0.0.1 --port 5231 --strictPort',
    url: 'http://127.0.0.1:5231',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
