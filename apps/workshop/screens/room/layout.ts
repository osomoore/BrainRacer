/** Pure (Phaser-free) room layout: where the ten station signs, the challenge board, the model and the walking stand points are. */
import { WS_BUDDIES, WS_ROOM, WS_UI, STAGE } from '../../config';

export type LayoutKind = 'wide' | 'tall';

/** Center-based rectangle. */
export interface Rect { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

export interface StationSlot extends Rect { aspect: string; stand: Point }
export interface RoomLayout {
  size: { w: number; h: number };
  stations: StationSlot[];
  buddyStation: Rect & { stand: Point };
  buddyBar: Rect;
  /**
   * Where a workshop without buddies shows its own win meter (Faery Tale: the bar that earns room backgrounds).
   * It takes over the slot `buddyBar` would have used, since the two can never both be on screen. Zero-sized
   * whenever buddies are on.
   */
  roomBar: Rect;
  worldButton: Rect;
  /** Compact Faery Tale shortcuts, placed outside the station and challenge-board areas. */
  birthdayButton: Rect;
  homeButton: Rect;
  buddy: Point & { size: number };
  board: Rect & { stand: Point };
  characterHome: Point;
  /** Model stands at (x, groundY); it must fit inside maxW x maxH above the ground. */
  model: { x: number; groundY: number; maxW: number; maxH: number };
  /** Top of the floor band (the wall ends here). */
  floorY: number;
}

export function paneSize(kind: LayoutKind): { w: number; h: number } {
  return { w: kind === 'wide' ? STAGE.w : STAGE.w / 2, h: STAGE.h };
}

/**
 * `buddiesOn` (default true, matching the historic layout) tells the layout whether the win-based buddy station
 * sign and progress bar are shown. Faery Tale passes false: it has its own `friend` companion aspect, so those
 * two regions aren't reserved and the furniture that used to share the top wall with the buddy sign re-centres
 * to use the freed space instead of leaving a gap.
 */
export function roomLayout(kind: LayoutKind, aspects: readonly string[], buddiesOn: boolean = true, adminMode = false): RoomLayout {
  const size = paneSize(kind);
  const { signX, signY, buddyX, buddySize } = WS_BUDDIES.room[kind];
  const buddyStation = buddiesOn
    ? {
        x: signX, y: signY, w: WS_BUDDIES.signW, h: WS_BUDDIES.signH,
        stand: kind === 'wide'
          ? { x: signX, y: signY + WS_BUDDIES.signH / 2 + 90 }
          : { x: signX, y: signY - WS_BUDDIES.signH / 2 },
      }
    : { x: signX, y: signY, w: 0, h: 0, stand: { x: signX, y: signY } };
  const { barX, barW } = WS_BUDDIES.room.wide;
  const barSlot = kind === 'wide'
    ? { x: barX, y: WS_BUDDIES.barY, w: barW, h: WS_BUDDIES.barH }
    : { ...WS_BUDDIES.roomStrip };
  const empty = { x: barSlot.x, y: barSlot.y, w: 0, h: 0 };
  const buddyBar = buddiesOn ? barSlot : empty;
  const roomBar = buddiesOn ? empty : barSlot;
  const worldButton = {
    x: size.w - WS_UI.worldButton.inset - WS_UI.tapMin / 2,
    y: WS_UI.worldButton.y, w: WS_UI.tapMin, h: WS_UI.tapMin,
  };
  const birthdayButton = kind === 'wide'
    ? { x: 1580, y: 990, w: 210, h: 120 }
    : { x: size.w / 2, y: 170, w: 210, h: 120 };
  const homeButton = kind === 'wide'
    ? adminMode ? { x: size.w / 2, y: 265, w: 210, h: 120 } : { x: 340, y: 990, w: 210, h: 120 }
    : { x: size.w / 2, y: 310, w: 210, h: 120 };
  const sign = WS_ROOM.signSize[kind];
  // One slot order for every station count, so unlocking a station ADDS a sign instead of rearranging the room.
  // The old layout had a separate "few stations" arrangement and switched to the full one past six stations,
  // which moved every sign a child had already learned the position of the moment they earned the next one
  // (playtest: "when boots unlocked, the outfit cards all changed positions"). Slots fill down the right wall
  // and up the left, so the set of occupied positions at a full ten is the same as it has always been.
  const slots: (Point & { fromTop?: boolean })[] = [];
  if (kind === 'wide') {
    const lx = 190, rx = size.w - 190;
    // The first three rows stay above `floorY`, so a room of six or fewer keeps every sign on the wall; the
    // fourth row is the only one that reaches down onto the floor band.
    for (const y of [225, 420, 615, 840]) slots.push({ x: rx, y }, { x: lx, y });
    // The top wall fills last: those two are the only slots whose stand point is below the sign rather than
    // beside it, and leaving them until the end keeps the channel above the model clear while stations are few.
    // With the buddy sign off there's no third sign crowding the right half, so the pair spreads wider.
    const [topL, topR] = buddiesOn ? [760, 1160] : [640, 1280];
    slots.push({ x: topL, y: 110, fromTop: true }, { x: topR, y: 110, fromTop: true });
  } else {
    const lx = WS_ROOM.tallRoom.stationInset, rx = size.w - lx;
    for (const y of WS_ROOM.tallRoom.fullRows) slots.push({ x: lx, y }, { x: rx, y });
  }
  const stations: StationSlot[] = aspects.map((aspect, i) => {
    const p = slots[i] ?? { x: size.w / 2, y: size.h / 2 };
    const fromTop = p.fromTop === true;
    const toCenter = p.x < size.w / 2 ? 1 : -1;
    const stand = fromTop
      ? { x: p.x, y: p.y + sign.h / 2 + 90 }
      : { x: p.x + toCenter * (sign.w / 2 + 70), y: p.y + 45 };
    return { aspect, x: p.x, y: p.y, w: sign.w, h: sign.h, stand };
  });
  if (kind === 'wide') {
    const board = { x: size.w / 2, y: 950, w: 620, h: 190 };
    const stand = { x: board.x - board.w / 2 - 70, y: 905 };
    return {
      size, stations, buddyStation, buddyBar, roomBar, worldButton, birthdayButton, homeButton, characterHome: stand,
      // With the buddy station/bar gone, the roaming creature's home point and the model box both get a
      // little more of the freed width (the creature shifts right, the model widens, both stay centred/clear).
      buddy: { x: buddiesOn ? buddyX : buddyX + 70, y: 820, size: buddySize },
      board: { ...board, stand },
      model: { x: size.w / 2, groundY: 820, maxW: buddiesOn ? 900 : 1000, maxH: 560 },
      floorY: 713,
    };
  }
  const { board, characterHome, model } = WS_ROOM.tallRoom;
  return {
    size, stations, buddyStation, buddyBar, roomBar, worldButton, birthdayButton, homeButton, characterHome,
    buddy: { x: buddyX, y: 770, size: buddySize },
    board: { ...board, stand: { x: board.x + board.w / 2 + 34, y: board.y } },
    model,
    floorY: 713,
  };
}

/** Where the character stands when the room opens. */
export function standOf(layout: RoomLayout, from: string | undefined): Point {
  if (layout.size.w < STAGE.w) return { ...layout.characterHome };
  if (from === 'buddies') return { ...layout.buddyStation.stand };
  const st = layout.stations.find((s) => s.aspect === from);
  return st ? { ...st.stand } : { ...layout.board.stand };
}

export function dist(a: Point, b: Point): number { return Math.hypot(b.x - a.x, b.y - a.y); }

/** Seconds to walk between two points. */
export function walkSeconds(a: Point, b: Point, speed: number = WS_ROOM.walkSpeed): number { return dist(a, b) / speed; }

/** Moves `from` toward `to` by `step` px; `arrived` when it reaches it. */
export function stepToward(from: Point, to: Point, step: number): { p: Point; arrived: boolean } {
  const d = dist(from, to);
  if (d <= step) return { p: { ...to }, arrived: true };
  const k = step / d;
  return { p: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }, arrived: false };
}

export const rectsOverlap = (a: Rect, b: Rect): boolean => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
