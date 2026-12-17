import { describe, expect, it } from 'vitest';
import { ParticleQualityStore, getParticleQuality, setParticleQuality, type StorageLike } from './particleQuality';

function memStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
}

describe('ParticleQualityStore', () => {
  it('defaults to normal', () => {
    expect(new ParticleQualityStore(memStorage()).get()).toBe('normal');
  });

  it('persists a setting across reads, including a fresh instance over the same storage', () => {
    const storage = memStorage();
    const store = new ParticleQualityStore(storage);
    store.set('light');
    expect(store.get()).toBe('light');
    expect(new ParticleQualityStore(storage).get()).toBe('light');
    store.set('off');
    expect(store.get()).toBe('off');
  });

  it('falls back to memory when storage throws (private browsing, some TV boxes)', () => {
    const broken: StorageLike = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    const store = new ParticleQualityStore(broken);
    expect(store.get()).toBe('normal');
    store.set('light');
    expect(store.get()).toBe('light');
  });

  it('ignores garbage values and falls back to the in-memory default', () => {
    const storage = memStorage();
    storage.data.set('workshop.particleQuality.v1', 'ultra');
    expect(new ParticleQualityStore(storage).get()).toBe('normal');
  });

  it('the module-level default store round-trips too', () => {
    setParticleQuality('light');
    expect(getParticleQuality()).toBe('light');
    setParticleQuality('normal');
    expect(getParticleQuality()).toBe('normal');
  });
});
