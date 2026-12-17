import { afterEach, describe, expect, it } from 'vitest';
import { WS_PARTICLE_QUALITY } from '../config';
import {
  ParticleQualityStore, getParticleQuality, qualityScaledCount, qualityScaledLifespan, setParticleQuality,
  type StorageLike,
} from './particleQuality';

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

describe('qualityScaledCount', () => {
  afterEach(() => setParticleQuality('normal'));

  it('leaves the count unchanged for normal', () => {
    setParticleQuality('normal');
    expect(qualityScaledCount(50)).toBe(50);
  });

  it('thins the count for light, by WS_PARTICLE_QUALITY.lightScale, never below 1', () => {
    setParticleQuality('light');
    expect(qualityScaledCount(30)).toBe(Math.round(30 * WS_PARTICLE_QUALITY.lightScale));
    expect(qualityScaledCount(1)).toBeGreaterThanOrEqual(1);
  });

  it('drops the count to 0 for off', () => {
    setParticleQuality('off');
    expect(qualityScaledCount(50)).toBe(0);
  });
});

describe('qualityScaledLifespan', () => {
  afterEach(() => setParticleQuality('normal'));

  it('scales a lifespan up for normal (particles live longer, per WS_PARTICLE_QUALITY.lifespanScale)', () => {
    setParticleQuality('normal');
    expect(qualityScaledLifespan(1000)).toBe(Math.round(1000 * WS_PARTICLE_QUALITY.lifespanScale.normal));
    expect(qualityScaledLifespan(1000)).toBeGreaterThan(1000);
  });

  it('scales a lifespan down a little for light, on top of its count thinning', () => {
    setParticleQuality('light');
    expect(qualityScaledLifespan(1000)).toBe(Math.round(1000 * WS_PARTICLE_QUALITY.lifespanScale.light));
  });

  it('never returns below 1ms', () => {
    setParticleQuality('light');
    expect(qualityScaledLifespan(0)).toBeGreaterThanOrEqual(1);
  });
});
