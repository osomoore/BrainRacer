/**
 * Dev-mode testing helper: step every plant's growth stage up or down the
 * `wild -> seedling -> young -> mature` chain so a human can see every stage
 * of plant art without playing for days. Pure, Phaser-free, no `Math.random`.
 *
 * `wilting` is not part of the chain (it is a temporary side-branch recorded
 * via `Plant.wiltedFrom`, not a growth stage) — both buttons leave wilting
 * plants untouched rather than silently curing or worsening them.
 */
import { GARDEN } from '../../src/config/gardenConfig';
import type { GardenState, Plant, PlantKind, PlantState } from './rules';

export type MaturityDirection = 'advance' | 'decrease';

const CHAIN = GARDEN.devMaturityChain as readonly PlantState[];

/** Where `state` sits on the dev-mode chain, stepped one place toward `direction`.
 * States outside the chain (currently only `wilting`) are returned unchanged. */
export function stepMaturityState(state: PlantState, direction: MaturityDirection): PlantState {
  const index = CHAIN.indexOf(state);
  if (index < 0) return state;
  const next = direction === 'advance' ? Math.min(index + 1, CHAIN.length - 1) : Math.max(index - 1, 0);
  return CHAIN[next];
}

/** Applies `stepMaturityState` to a single plant in place, keeping the fields that
 * are only meaningful at specific stages consistent with the new stage. */
export function stepPlantMaturity(plant: Plant, direction: MaturityDirection): boolean {
  const next = stepMaturityState(plant.state, direction);
  if (next === plant.state) return false;
  plant.state = next;
  if (next !== 'mature') { delete plant.seedReady; plant.matureCareCount = 0; }
  if (next !== 'young') plant.youngCareCount = 0;
  return true;
}

/** Applies a plant's native species before its first dev-mode growth step. */
export function stepPlantMaturityWithNative(plant: Plant, direction: MaturityDirection, native?: PlantKind): boolean {
  if (direction === 'advance' && plant.state === 'wild' && native) plant.kind = { ...native };
  return stepPlantMaturity(plant, direction);
}

/** Steps every plant in `state.plants` one stage along the dev-mode chain.
 * Mutates the garden state in place (through the same `Plant` fields the normal
 * rules path uses, so a save written afterwards stays loadable) and returns how
 * many plants actually changed. */
export function stepGardenMaturity(state: GardenState, direction: MaturityDirection, native?: (questionId: number) => PlantKind | undefined): number {
  let changed = 0;
  for (const [id, plant] of Object.entries(state.plants)) {
    if (stepPlantMaturityWithNative(plant, direction, native?.(Number(id)))) changed++;
  }
  return changed;
}
