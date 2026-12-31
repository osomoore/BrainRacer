/** Compile-time product target and the tiny set of host lifecycle hooks Workshop needs. */
import { isQuizCruisers } from '../../../src/config/quizCruisers';

export const isStore = import.meta.env?.MODE === 'store' || isQuizCruisers;
export type PlatformName = 'web' | 'android' | 'ios' | 'desktop';

export interface Platform {
  readonly name: PlatformName;
  readonly isStore: boolean;
  exitApp(): void;
  onPause(callback: () => void): () => void;
  onResume(callback: () => void): () => void;
}

function listen(event: 'pause' | 'resume', callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const handler = () => {
    if (event === 'pause' ? document.hidden : !document.hidden) callback();
  };
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}

export let platform: Platform = {
  name: 'web',
  isStore,
  exitApp() {},
  onPause: callback => listen('pause', callback),
  onResume: callback => listen('resume', callback),
};

export async function initStorePlatform(): Promise<void> {
  // Fire OS 7 can ship Chromium 87. Install the built-ins used by store games before launch.
  if (!Object.hasOwn) {
    Object.defineProperty(Object, 'hasOwn', {
      configurable: true,
      writable: true,
      value: (object: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(object, key),
    });
  }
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
  const { initNativePlatform } = await import('./native');
  const native = await initNativePlatform(isStore);
  if (native) platform = native;
}
