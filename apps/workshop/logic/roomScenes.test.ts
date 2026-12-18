import { describe, expect, it } from 'vitest';
import { WS_BUDDIES } from '../config';
import { DEFAULT_FAERY_ROOM_SCENE, FAERY_ROOM_SCENES } from '../art/faery/roomScenes';
import {
  allRoomsUnlocked, availableRoomScenes, createFaeryRooms, normalizeFaeryRooms,
  recordRoomWin, roomSceneName, winsToNextRoom, type FaeryRooms,
} from './roomScenes';

const STEP = WS_BUDDIES.winsPerUnlock;

/** Play `wins` ordinary challenges, collecting whatever rooms were handed over. */
function play(wins: number, seed = 7): { rooms: FaeryRooms; earned: string[] } {
  let rooms = createFaeryRooms();
  const earned: string[] = [];
  for (let i = 1; i <= wins; i++) {
    const result = recordRoomWin(rooms, seed + i);
    rooms = result.rooms;
    if (result.unlocked) earned.push(result.unlocked);
  }
  return { rooms, earned };
}

describe('earning room backgrounds through ordinary wins', () => {
  it('starts with only the default room and an empty bar', () => {
    const rooms = createFaeryRooms();
    expect(rooms).toEqual({ unlocked: [], progress: 0 });
    expect(availableRoomScenes(rooms)).toEqual([DEFAULT_FAERY_ROOM_SCENE]);
    expect(winsToNextRoom(rooms)).toBe(STEP);
  });

  it('hands over a room on the tenth win and not before', () => {
    const almost = play(STEP - 1);
    expect(almost.earned).toEqual([]);
    expect(almost.rooms.progress).toBe(STEP - 1);
    expect(winsToNextRoom(almost.rooms)).toBe(1);

    const due = play(STEP);
    expect(due.earned).toHaveLength(1);
    // The bar resets rather than carrying over, so the next room is a fresh ten wins away.
    expect(due.rooms.progress).toBe(0);
    expect(availableRoomScenes(due.rooms)).toHaveLength(2);
  });

  it('never repeats a room and stops cleanly once all twelve are owned', () => {
    const everything = play(STEP * FAERY_ROOM_SCENES.length + STEP * 3);
    expect(new Set(everything.earned).size).toBe(everything.earned.length);
    expect(everything.earned).toHaveLength(FAERY_ROOM_SCENES.length);
    expect(allRoomsUnlocked(everything.rooms)).toBe(true);
    // Extra wins past the last room must not keep firing unlocks or push the bar around.
    const after = recordRoomWin(everything.rooms, 99);
    expect(after.unlocked).toBeUndefined();
    expect(after.rooms).toEqual(everything.rooms);
    expect(winsToNextRoom(everything.rooms)).toBe(0);
  });

  it('gives different children a different order from the same play', () => {
    expect(play(STEP * 3, 7).earned).not.toEqual(play(STEP * 3, 4100).earned);
    // ...but one child's own sequence is reproducible, since progression must not drift between loads.
    expect(play(STEP * 3, 7).earned).toEqual(play(STEP * 3, 7).earned);
  });

  it('includes the default room in the picker without ever listing it as earned', () => {
    const rooms = normalizeFaeryRooms({ unlocked: [DEFAULT_FAERY_ROOM_SCENE, 'misty-falls'], progress: 2 });
    // The default is free, so owning it is meaningless - it must not show up twice in the picker.
    expect(availableRoomScenes(rooms)).toEqual([DEFAULT_FAERY_ROOM_SCENE, 'misty-falls']);
  });

  it('repairs malformed saves', () => {
    expect(normalizeFaeryRooms(null)).toEqual({ unlocked: [], progress: 0 });
    expect(normalizeFaeryRooms({ unlocked: ['nope', 'misty-falls', 'misty-falls'], progress: 999 }))
      .toEqual({ unlocked: ['misty-falls'], progress: STEP - 1 });
    expect(normalizeFaeryRooms({ unlocked: [], progress: -4 })).toEqual({ unlocked: [], progress: 0 });
    // A complete collection shows a full bar, not a part-filled one with nothing left to earn.
    const all = normalizeFaeryRooms({ unlocked: FAERY_ROOM_SCENES.map(({ id }) => id), progress: 3 });
    expect(all.progress).toBe(STEP);
  });

  it('names every room for the picker', () => {
    for (const { id, name } of FAERY_ROOM_SCENES) expect(roomSceneName(id)).toBe(name);
    expect(roomSceneName('not-a-room')).toBe('not-a-room');
  });
});
