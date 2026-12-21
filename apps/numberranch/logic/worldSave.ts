import { readShared, writeShared } from '../../../shared/storage';
import { emptyHerdLedger, type HerdLedger } from './habitatHerd';
import { isRegionKey } from './expandedTerrain';
import type { RegionKey } from './proceduralTerrain';

/** Checkpoint and herd data belong to one generated world, independently of town progression. */
export interface WorldProgress {
  checkpoint: RegionKey;
  herd: HerdLedger;
}

const WORLD_VERSION = 1;
const IDENTITY_KEY = 'numberranch.worldIdentity.v1';
const PROGRESS_KEY = 'numberranch.worldProgress.v1';
const LEGACY_PASTURE_KEY = 'numberranch.pasture.v1';

function validSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function generatedSeed(): number {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const words = new Uint32Array(1);
    cryptoApi.getRandomValues(words);
    return words[0];
  }
  // Date is only a fallback for runtimes without Web Crypto; this is sampled once and saved.
  return Date.now() >>> 0;
}

/** Resolve and persist Player 1's world identity. A caller supplied seed starts a new world. */
export function resolveWorldSeed(profileId: string, requestedSeed?: number, legacySeed?: number): number {
  if (validSeed(requestedSeed)) {
    const identities = readShared<unknown>(IDENTITY_KEY, {});
    writeShared(IDENTITY_KEY, { ...(isRecord(identities) ? identities : {}), [profileId]: requestedSeed });
    return requestedSeed;
  }

  const identities = readShared<unknown>(IDENTITY_KEY, {});
  if (isRecord(identities) && validSeed(identities[profileId])) return identities[profileId];

  const legacy = validSeed(legacySeed) ? legacySeed : (() => {
    const pasture = readShared<unknown>(LEGACY_PASTURE_KEY, {});
    return isRecord(pasture) && validSeed(pasture.seed) ? pasture.seed : undefined;
  })();
  const seed = legacy ?? generatedSeed();
  writeShared(IDENTITY_KEY, { ...(isRecord(identities) ? identities : {}), [profileId]: seed });
  return seed;
}

function progressKey(profileId: string, seed: number): string {
  return `${PROGRESS_KEY}.g${WORLD_VERSION}.${encodeURIComponent(profileId)}.${seed}`;
}

function isWorldProgress(value: unknown): value is WorldProgress {
  if (!isRecord(value) || !isRegionKey(value.checkpoint) || !isRecord(value.herd)) return false;
  if (!Number.isFinite(value.herd.elapsed) || (value.herd.elapsed as number) < 0 || !isRecord(value.herd.slots)) return false;
  return Object.values(value.herd.slots).every(entry => isRecord(entry)
    && Number.isSafeInteger(entry.generation) && (entry.generation as number) >= 0
    && Number.isFinite(entry.readyAt) && (entry.readyAt as number) >= 0
    && (entry.number === undefined || (Number.isInteger(entry.number) && (entry.number as number) >= 1 && (entry.number as number) <= 100)));
}

export function loadWorldProgress(profileId: string, seed: number): WorldProgress {
  const saved: unknown = readShared<unknown>(progressKey(profileId, seed), null);
  if (!isWorldProgress(saved)) return { checkpoint: 'scrubland', herd: emptyHerdLedger() };
  return { checkpoint: saved.checkpoint, herd: saved.herd };
}

export function saveWorldProgress(profileId: string, seed: number, progress: WorldProgress): void {
  if (!validSeed(seed) || !isWorldProgress(progress)) return;
  writeShared(progressKey(profileId, seed), progress);
}
