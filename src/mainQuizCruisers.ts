import { initStorePlatform } from '../apps/workshop/platform/target';

async function start(): Promise<void> {
  // Release launches always go through the title and ignore the website's URL switches.
  if (location.search || location.hash) history.replaceState(null, '', location.pathname);
  // Older Android WebViews lack structuredClone. Racer saves and settings are plain JSON data.
  globalThis.structuredClone ??= value => JSON.parse(JSON.stringify(value));
  Object.hasOwn ??= (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  if (!Array.prototype.at) {
    Object.defineProperty(Array.prototype, 'at', {
      configurable: true,
      writable: true,
      value<T>(this: T[], index: number): T | undefined {
        const offset = Math.trunc(index) || 0;
        const i = offset < 0 ? this.length + offset : offset;
        return i >= 0 && i < this.length ? this[i] : undefined;
      },
    });
  }
  await initStorePlatform();
  const { bootRacer } = await import('./launch');
  bootRacer();
}

void start();
