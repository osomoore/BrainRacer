/**
 * Faery room backgrounds ("Homes") earned by ordinary play: a bar climbs to `WS_BUDDIES.winsPerUnlock` wins and
 * then hands over one of the twelve painted rooms. This is Faery's replacement for the win-based buddy unlocks
 * the other two workshops use (`WS_BUDDIES_ENABLED.faery` is false, because Faery roams its equipped Friend
 * instead), so it deliberately reuses the same cadence and the same bar so the room reads the same to a child.
 *
 * Phaser-free on purpose: the room only draws what these functions decide.
 */
import { WS_BUDDIES } from '../config';
import { Rng } from '../../../src/core/rng';
import { DEFAULT_FAERY_ROOM_SCENE, FAERY_ROOM_SCENES, type FaeryRoomScene } from '../art/faery/roomScenes';

export type FaeryRoomSceneId = FaeryRoomScene['id'];

export interface FaeryRooms {
  /** Earned room ids, in the order they were won. The default room is always usable and never listed here. */
  unlocked: FaeryRoomSceneId[];
  /** Wins since the last room was handed over, 0..winsPerUnlock-1. */
  progress: number;
}

const ALL_IDS = FAERY_ROOM_SCENES.map(({ id }) => id);
const VALID = new Set<string>(ALL_IDS);

/** Every room a profile may choose right now: the default is free, the rest are earned. */
export function availableRoomScenes(rooms: FaeryRooms | undefined): FaeryRoomSceneId[] {
  const earned = rooms?.unlocked.filter((id) => id !== DEFAULT_FAERY_ROOM_SCENE) ?? [];
  return [DEFAULT_FAERY_ROOM_SCENE, ...earned];
}

export function roomSceneName(id: string): string {
  return FAERY_ROOM_SCENES.find((scene) => scene.id === id)?.name ?? id;
}

export function createFaeryRooms(): FaeryRooms {
  return { unlocked: [], progress: 0 };
}

/** Untrusted save data: drop unknown ids and duplicates, and clamp the bar inside one unlock step. */
export function normalizeFaeryRooms(raw: unknown): FaeryRooms {
  if (!raw || typeof raw !== 'object') return createFaeryRooms();
  const value = raw as Partial<FaeryRooms>;
  const unlocked = Array.isArray(value.unlocked)
    ? [...new Set(value.unlocked.filter((id): id is FaeryRoomSceneId => typeof id === 'string' && VALID.has(id)))]
    : [];
  const progress = Number.isFinite(value.progress) ? Math.floor(value.progress!) : 0;
  // A profile that already owns every room keeps a full bar rather than a confusing part-filled one.
  const capped = unlocked.length >= ALL_IDS.length
    ? WS_BUDDIES.winsPerUnlock
    : Math.max(0, Math.min(WS_BUDDIES.winsPerUnlock - 1, progress));
  return { unlocked: unlocked.slice(0, ALL_IDS.length), progress: capped };
}

export function allRoomsUnlocked(rooms: FaeryRooms): boolean {
  return rooms.unlocked.length >= ALL_IDS.length;
}

/**
 * Count one ordinary win. Returns the new state and, on the tenth, the room just earned. The pick is seeded so a
 * profile's sequence is reproducible but differs between children; `Rng` rather than `Math.random` because this
 * is progression, not cosmetic jitter.
 */
export function recordRoomWin(rooms: FaeryRooms, seed: number): { rooms: FaeryRooms; unlocked?: FaeryRoomSceneId } {
  if (allRoomsUnlocked(rooms)) return { rooms };
  const progress = rooms.progress + 1;
  if (progress < WS_BUDDIES.winsPerUnlock) return { rooms: { ...rooms, progress } };
  const owned = new Set<string>(rooms.unlocked);
  const remaining = ALL_IDS.filter((id) => !owned.has(id));
  if (!remaining.length) return { rooms: { ...rooms, progress: WS_BUDDIES.winsPerUnlock } };
  const unlocked = remaining[new Rng(seed).int(0, remaining.length - 1)];
  return { rooms: { unlocked: [...rooms.unlocked, unlocked], progress: 0 }, unlocked };
}

/** Wins still to go before the next room, for the room's bar and its waiting message. */
export function winsToNextRoom(rooms: FaeryRooms): number {
  return allRoomsUnlocked(rooms) ? 0 : WS_BUDDIES.winsPerUnlock - rooms.progress;
}
