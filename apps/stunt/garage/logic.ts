/** Pure garage logic (no Phaser): what can be picked, the cursor, and the effect of a pad / key action. */
import { STUNT_GARAGE } from '../config';
import type { LevelId, StuntPlayerSave } from '../core/types';
import { DEFAULT_CAR, equip, selectVehicle, UNLOCK_ORDER, VEHICLE_ORDER, VEHICLE_UNLOCKS } from '../logic/save';

export type GarageAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';
export type GarageRow = 'vehicle' | 'aspect' | 'item';
export const GARAGE_ROWS: readonly GarageRow[] = ['vehicle', 'aspect', 'item'];

export interface GarageState { row: GarageRow; vehicle: number; aspect: number; item: number }

/** Short kid labels (a paint colour is drawn as a swatch, the label is its caption). */
export const PART_LABEL: Readonly<Record<string, string>> = {
  'body.van': 'Van', 'body.sports': 'Sports', 'body.truck': 'Pickup',
  'paint.blue': 'Blue', 'paint.yellow': 'Yellow', 'paint.red': 'Red', 'paint.green': 'Green', 'paint.black': 'Black', 'paint.rainbow': 'Rainbow',
  'wheels.road': 'Road', 'wheels.racing': 'Racing', 'wheels.snow': 'Snow', 'wheels.mud': 'Mud',
  'extra.roofRack': 'Rack', 'extra.rocket': 'Rocket', 'extra.spoiler': 'Spoiler', 'extra.rallyLights': 'Lights', 'extra.floats': 'Floats',
  'extra.snorkel': 'Snorkel', 'extra.radiator': 'Radiator', 'extra.winch': 'Winch',
  'bumpers.small': 'Small', 'bumpers.big': 'Big', 'bumpers.rubber': 'Rubber', 'bumpers.pusher': 'Pusher',
  'engine.small': 'Small', 'engine.turbo': 'Turbo', 'engine.big': 'Big',
  'springs.soft': 'Soft', 'springs.sport': 'Sporty', 'springs.bouncy': 'Bouncy',
  'shape.boxy': 'Boxy', 'shape.round': 'Round',
};

export const ASPECT_LABEL: Readonly<Record<string, string>> = {
  paint: 'Paint', wheels: 'Wheels', extra: 'Extras', bumpers: 'Bumpers', engine: 'Engine', springs: 'Springs', shape: 'Shape',
};

/** How to earn each locked vehicle. */
export const VEHICLE_HINT: Readonly<Record<string, string>> = { 'body.sports': 'Finish a Mid Math track', 'body.truck': 'Finish an Advanced Tricks track' };

/** Level that unlocks a body, for the lock hint. */
export function unlockLevel(bodyId: string): LevelId | null {
  for (const [lvl, b] of Object.entries(VEHICLE_UNLOCKS)) if (b === bodyId) return lvl as LevelId;
  return null;
}

export const label = (id: string): string => PART_LABEL[id] ?? (id.split('.')[1] ?? id);

export interface VehicleTile { id: string; label: string; owned: boolean; hint: string }

export function vehicleTiles(save: StuntPlayerSave): VehicleTile[] {
  return VEHICLE_ORDER.map((id) => ({ id, label: label(id), owned: save.vehicles.includes(id), hint: VEHICLE_HINT[id] ?? '' }));
}

/** Options for one aspect: the starter first, then unlocked parts in award order. */
export function aspectOptions(save: StuntPlayerSave, aspect: string): string[] {
  const order = [DEFAULT_CAR[aspect], ...UNLOCK_ORDER].filter((id): id is string => !!id && id.startsWith(`${aspect}.`));
  return order.filter((id, i) => order.indexOf(id) === i && save.unlocked.includes(id));
}

/** Aspects the player can actually choose in (two or more options). */
export function garageAspects(save: StuntPlayerSave): string[] {
  return STUNT_GARAGE.aspects.filter((a) => aspectOptions(save, a).length >= 2);
}

function itemIndex(save: StuntPlayerSave, aspect: string | undefined): number {
  if (!aspect) return 0;
  return Math.max(0, aspectOptions(save, aspect).indexOf(save.car[aspect]));
}

export function initialGarageState(save: StuntPlayerSave): GarageState {
  const aspects = garageAspects(save);
  return { row: 'vehicle', vehicle: Math.max(0, VEHICLE_ORDER.indexOf(save.vehicle)), aspect: 0, item: itemIndex(save, aspects[0]) };
}

/** Keep the state valid for a save (after unlocks changed). */
export function clampState(save: StuntPlayerSave, st: GarageState): GarageState {
  const aspects = garageAspects(save);
  const aspect = Math.min(st.aspect, Math.max(0, aspects.length - 1));
  const n = aspects[aspect] ? aspectOptions(save, aspects[aspect]).length : 0;
  let row = st.row;
  if (!aspects.length && row !== 'vehicle') row = 'vehicle';
  return { row, vehicle: Math.min(Math.max(0, st.vehicle), VEHICLE_ORDER.length - 1), aspect, item: Math.min(Math.max(0, st.item), Math.max(0, n - 1)) };
}

export interface StepResult { save: StuntPlayerSave; state: GarageState; close: boolean }

/**
 * One pad / key action. Up/down change the row (vehicle, part type, part); left/right move along the row and take
 * effect at once (a live preview): owned vehicles are driven, parts are equipped. Locked vehicles only get the cursor.
 * Confirm or back closes the garage.
 */
export function garageStep(save: StuntPlayerSave, st0: GarageState, a: GarageAction): StepResult {
  const st = clampState(save, st0);
  if (a === 'confirm' || a === 'back') return { save, state: st, close: true };
  const rows = garageAspects(save).length ? GARAGE_ROWS : GARAGE_ROWS.slice(0, 1);
  const ri = rows.indexOf(st.row);
  if (a === 'up' || a === 'down') {
    const row = rows[Math.min(rows.length - 1, Math.max(0, ri + (a === 'down' ? 1 : -1)))];
    return { save, state: { ...st, row }, close: false };
  }
  const d = a === 'right' ? 1 : -1;
  const aspects = garageAspects(save);
  if (st.row === 'vehicle') {
    const vehicle = Math.min(VEHICLE_ORDER.length - 1, Math.max(0, st.vehicle + d));
    return { save: selectVehicle(save, VEHICLE_ORDER[vehicle]), state: { ...st, vehicle }, close: false };
  }
  if (st.row === 'aspect') {
    const aspect = Math.min(aspects.length - 1, Math.max(0, st.aspect + d));
    return { save, state: { ...st, aspect, item: itemIndex(save, aspects[aspect]) }, close: false };
  }
  const opts = aspectOptions(save, aspects[st.aspect]);
  const item = Math.min(opts.length - 1, Math.max(0, st.item + d));
  return { save: equip(save, opts[item]), state: { ...st, item }, close: false };
}

/** Tap on a vehicle tile / part tile / aspect tile: same effect as moving the cursor there. */
export function garagePick(save: StuntPlayerSave, st0: GarageState, row: GarageRow, index: number): StepResult {
  const st = clampState(save, st0);
  if (row === 'vehicle') {
    const vehicle = Math.min(VEHICLE_ORDER.length - 1, Math.max(0, index));
    return { save: selectVehicle(save, VEHICLE_ORDER[vehicle]), state: { ...st, row, vehicle }, close: false };
  }
  const aspects = garageAspects(save);
  if (row === 'aspect') {
    const aspect = Math.min(aspects.length - 1, Math.max(0, index));
    return { save, state: { ...st, row, aspect, item: itemIndex(save, aspects[aspect]) }, close: false };
  }
  const opts = aspectOptions(save, aspects[st.aspect]);
  const item = Math.min(opts.length - 1, Math.max(0, index));
  return { save: opts[item] ? equip(save, opts[item]) : save, state: { ...st, row, item }, close: false };
}
