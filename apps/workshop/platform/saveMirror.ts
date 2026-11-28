/**
 * Mirrors app-owned localStorage saves into a Preferences-style native store.
 * This module stays platform agnostic: callers pass the native adapter after its
 * plugin has initialized, then await installSaveMirror before reading saves.
 */

export interface PreferencesLike {
  keys(): Promise<{ keys: string[] }>;
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}

export interface SaveStorage {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
}

const OWNED_PREFIXES = ['brainracer.', 'workshop.', 'world.', 'hub.', 'worldSeed.'];

function isOwnedKey(key: string): boolean {
  return OWNED_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function warn(error: unknown): void {
  try { console.warn('[saveMirror] Native save backup failed', error); } catch { /* diagnostics must not affect saves */ }
}

/**
 * Restore native saves, then intercept localStorage writes/removals. Native
 * writes are serialized so a later removal cannot be overtaken by an old set.
 */
export async function installSaveMirror(
  preferences: PreferencesLike,
  storage: SaveStorage = globalThis.localStorage,
): Promise<{ flush(): Promise<void>; uninstall(): void }> {
  const localSnapshot = new Map<string, string>();
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (key !== null && isOwnedKey(key)) {
      const value = storage.getItem(key);
      if (value !== null) localSnapshot.set(key, value);
    }
  }
  try {
    const { keys } = await preferences.keys();
    const nativeOwned = keys.filter(isOwnedKey);
    if (localSnapshot.size === 0) {
      const values = await Promise.all(nativeOwned.map(key => preferences.get({ key })));
      values.forEach(({ value }, index) => {
        if (value !== null) storage.setItem(nativeOwned[index], value);
      });
    } else {
      // Local saves win. Seed the mirror before pruning old keys.
      for (const [key, value] of localSnapshot) await preferences.set({ key, value });
      for (const key of nativeOwned) {
        if (!localSnapshot.has(key)) await preferences.remove({ key });
      }
    }
  } catch (error) {
    warn(error);
  }

  let writes = Promise.resolve();
  const enqueue = (operation: () => Promise<void>) => {
    writes = writes.then(operation).catch(warn);
  };
  const proxy = new Proxy(storage, {
    get(target, property) {
      if (property === 'setItem') return (key: string, value: string) => {
        target.setItem(key, value);
        if (isOwnedKey(String(key))) enqueue(() => preferences.set({ key: String(key), value: String(value) }));
      };
      if (property === 'removeItem') return (key: string) => {
        target.removeItem(key);
        if (isOwnedKey(String(key))) enqueue(() => preferences.remove({ key: String(key) }));
      };
      if (property === 'clear') return () => {
        const keys: string[] = [];
        for (let index = 0; index < target.length; index++) {
          const key = target.key(index);
          if (key !== null && isOwnedKey(key)) keys.push(key);
        }
        target.clear();
        for (const key of keys) enqueue(() => preferences.remove({ key }));
      };
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let installed = false;
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, enumerable: true, value: proxy });
    installed = true;
  } catch (error) {
    warn(error);
  }

  return {
    async flush() { await writes; },
    uninstall() {
      if (!installed) return;
      try {
        if (originalDescriptor) Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
        else Reflect.deleteProperty(globalThis, 'localStorage');
      } catch (error) { warn(error); }
      installed = false;
    },
  };
}
