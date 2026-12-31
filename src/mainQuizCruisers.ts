import { initStorePlatform } from '../apps/workshop/platform/target';

async function start(): Promise<void> {
  // Release launches always go through the title and ignore the website's URL switches.
  if (location.search || location.hash) history.replaceState(null, '', location.pathname);
  // Older Android WebViews lack structuredClone. Racer saves and settings are plain JSON data.
  globalThis.structuredClone ??= value => JSON.parse(JSON.stringify(value));
  await initStorePlatform();
  const { bootRacer } = await import('./launch');
  bootRacer();
}

void start();
