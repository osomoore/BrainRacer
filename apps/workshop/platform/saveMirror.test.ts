import { describe, expect, it, vi } from 'vitest';
import { installSaveMirror, type PreferencesLike, type SaveStorage } from './saveMirror';

class MemoryStorage implements SaveStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(String(key), String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

class MemoryPreferences implements PreferencesLike {
  readonly values = new Map<string, string>();
  async keys() { return { keys: [...this.values.keys()] }; }
  async get({ key }: { key: string }) { return { value: this.values.get(key) ?? null }; }
  async set({ key, value }: { key: string; value: string }) { this.values.set(key, value); }
  async remove({ key }: { key: string }) { this.values.delete(key); }
}

describe('save mirror', () => {
  it('restores native owned saves before installing interception when local owned storage is empty', async () => {
    const storage = new MemoryStorage();
    const preferences = new MemoryPreferences();
    preferences.values.set('workshop.players.v1', '{"profile":{}}');
    preferences.values.set('unrelated.key', 'ignored');

    const mirror = await installSaveMirror(preferences, storage);

    expect(storage.getItem('workshop.players.v1')).toBe('{"profile":{}}');
    expect(storage.getItem('unrelated.key')).toBeNull();
    mirror.uninstall();
  });

  it('does not restore native data when local owned keys already exist', async () => {
    const storage = new MemoryStorage();
    storage.setItem('brainracer.settings.v1', 'local');
    const preferences = new MemoryPreferences();
    preferences.values.set('workshop.players.v1', 'native');

    const mirror = await installSaveMirror(preferences, storage);

    expect(storage.getItem('workshop.players.v1')).toBeNull();
    expect(storage.getItem('brainracer.settings.v1')).toBe('local');
    mirror.uninstall();
  });

  it('seeds native Preferences from existing local data and removes stale owned snapshots afterward', async () => {
    const storage = new MemoryStorage();
    storage.setItem('worldSeed.v1', '42');
    const preferences = new MemoryPreferences();
    preferences.values.set('workshop.players.v1', 'stale');
    preferences.values.set('unrelated.key', 'untouched');

    const mirror = await installSaveMirror(preferences, storage);

    expect(preferences.values.get('worldSeed.v1')).toBe('42');
    expect(preferences.values.has('workshop.players.v1')).toBe(false);
    expect(preferences.values.get('unrelated.key')).toBe('untouched');
    mirror.uninstall();
  });

  it('does not partially restore if reading the native snapshot fails', async () => {
    const storage = new MemoryStorage();
    const preferences = new MemoryPreferences();
    preferences.values.set('workshop.players.v1', 'first');
    preferences.values.set('world.players.v1', 'second');
    preferences.get = vi.fn(async ({ key }) => {
      if (key === 'world.players.v1') throw new Error('native read failed');
      return { value: preferences.values.get(key) ?? null };
    });

    const mirror = await installSaveMirror(preferences, storage);

    expect(storage.length).toBe(0);
    expect(preferences.values.size).toBe(2);
    mirror.uninstall();
  });

  it('mirrors owned writes, removals and clear in order while leaving other keys alone', async () => {
    const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const storage = new MemoryStorage();
    const preferences = new MemoryPreferences();
    const set = vi.fn(async ({ key, value }: { key: string; value: string }) => { preferences.values.set(key, value); });
    const remove = vi.fn(async ({ key }: { key: string }) => { preferences.values.delete(key); });
    preferences.set = set;
    preferences.remove = remove;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
    try {
      const mirror = await installSaveMirror(preferences, storage);
      globalThis.localStorage.setItem('workshop.players.v1', 'first');
      globalThis.localStorage.setItem('world.players.v1', 'second');
      globalThis.localStorage.setItem('unrelated.key', 'ignored');
      globalThis.localStorage.removeItem('workshop.players.v1');
      await mirror.flush();
      expect(set).toHaveBeenCalledTimes(2);
      expect(remove).toHaveBeenCalledWith({ key: 'workshop.players.v1' });
      expect(preferences.values.get('world.players.v1')).toBe('second');
      expect(preferences.values.has('unrelated.key')).toBe(false);

      globalThis.localStorage.clear();
      await mirror.flush();
      expect(preferences.values.size).toBe(0);
      mirror.uninstall();
    } finally {
      if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('keeps a successful local write when native backup fails', async () => {
    const storage = new MemoryStorage();
    const preferences = new MemoryPreferences();
    preferences.set = vi.fn(async () => { throw new Error('offline'); });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
    try {
      const mirror = await installSaveMirror(preferences, storage);
      globalThis.localStorage.setItem('workshop.device.v1', 'saved');
      await mirror.flush();
      expect(storage.getItem('workshop.device.v1')).toBe('saved');
      expect(warn).toHaveBeenCalled();
      mirror.uninstall();
    } finally {
      warn.mockRestore();
      if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
