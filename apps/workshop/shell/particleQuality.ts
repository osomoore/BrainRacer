/**
 * Device-local particle-quality preference for Faery Tale's ambient FX (room/station/board element motes, song
 * notes, pixie dust, lantern light). Set from the grown-up admin screen (`shell/admin/AdminScene.ts`).
 *
 * This is NOT part of `DeviceSave` (`core/types.ts`): that type is orchestrator-owned and this package may not
 * edit it. Proposed contract change (see this package's final report): fold a `particleQuality` field into
 * `DeviceSave` so it survives alongside `adminMode`. Until then it lives in its own localStorage key, following
 * the same read/write-with-memory-fallback shape as `shell/store.ts` (`SaveStore`) so it behaves the same way
 * when storage is blocked (private browsing, some TV boxes) — reads fall back to the last value set this
 * session instead of crashing or silently resetting to 'normal' every frame. Storage is injectable, same as
 * `SaveStore`, so tests do not depend on a real `localStorage`.
 */

const KEY = 'workshop.particleQuality.v1';

export type ParticleQuality = 'normal' | 'light' | 'off';

const VALID: readonly ParticleQuality[] = ['normal', 'light', 'off'];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): StorageLike | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export class ParticleQualityStore {
  private memory: ParticleQuality = 'normal';
  constructor(private readonly storage: StorageLike | null = defaultStorage()) {}

  get(): ParticleQuality {
    try {
      const raw = this.storage?.getItem(KEY) ?? null;
      if (raw && (VALID as readonly string[]).includes(raw)) return raw as ParticleQuality;
    } catch { /* fall through to the in-memory value */ }
    return this.memory;
  }

  set(quality: ParticleQuality): void {
    this.memory = quality;
    try { this.storage?.setItem(KEY, quality); } catch { /* memory fallback only */ }
  }
}

const defaultStore = new ParticleQualityStore();

/** The current setting, defaulting to 'normal' when nothing has been saved yet or storage is unavailable. */
export function getParticleQuality(): ParticleQuality { return defaultStore.get(); }

export function setParticleQuality(quality: ParticleQuality): void { defaultStore.set(quality); }
