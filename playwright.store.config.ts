import { defineConfig } from '@playwright/test';

const port = Number(process.env.BRAINRACER_E2E_PORT || 5231);
const url = `http://127.0.0.1:${port}`;

/** Strict static preview of the store build; does not build or modify it. */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'storeSmoke.spec.ts',
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: url,
    viewport: { width: 1920, height: 1080 },
    channel: 'msedge',
    serviceWorkers: 'block',
  },
  webServer: {
    command: `npx vite preview --configLoader runner --mode store --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
