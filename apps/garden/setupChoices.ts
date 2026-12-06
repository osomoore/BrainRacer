import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { gardenEditionQuestions, GARDEN_EDITION_IDS, gardenStartingPointLevels, type GardenEdition } from './editions';
import bundledGardenLayout from './default-layout-cclcmqrw-2.json';
import { generateRandomIsland, starterQuestions } from './islandGenerator';
import type { GardenQuestion } from './questions';
import { createGarden, setAllowance, unlockCompletedRegions, type GardenState, type Points } from './rules';
import { prepareGardenImport } from './storage';
import { gardenWorldFromLayout, nativeGardenPlant, type GardenWorld, type PlannerLayout } from './world';

const STARTER_STAGES = ['seedling', 'seedling', 'seedling', 'young', 'young', 'mature'] as const;
const BUNDLED_LAYOUT = bundledGardenLayout as unknown as PlannerLayout;
const DEFAULT_GENERATOR = (seed: string, questions: readonly GardenQuestion[], edition: GardenEdition) =>
  generateRandomIsland(seed, questions, edition);

/** Focusable control names in setup order for the selected edition. */
export function setupFocusables(edition: GardenEdition): string[] {
  return [
    ...GARDEN_EDITION_IDS.map(id => `edition:${id}`),
    'new-island',
    ...(edition.allowsPointLevels ? ['points:10', 'points:20', 'points:30'] : []),
    'accept', 'back',
  ];
}

/** Keep keyboard/controller focus valid when the selected edition changes. */
export function clampSetupCursor(cursor: number, edition: GardenEdition): number {
  return Math.max(0, Math.min(setupFocusables(edition).length - 1, Math.trunc(cursor)));
}

/** Try up to five generated islands; only regular JBQ has a bundled fallback. */
export function generateSetupLayout(
  edition: GardenEdition,
  seed: () => string,
  generator: (seed: string, questions: readonly GardenQuestion[], edition: GardenEdition) => PlannerLayout = DEFAULT_GENERATOR,
): PlannerLayout | undefined {
  const questions = gardenEditionQuestions(edition);
  for (let attempt = 0; attempt < 5; attempt++) {
    try { return generator(seed(), questions, edition); } catch { /* try a fresh seed */ }
  }
  return edition.id === 'jbq' ? BUNDLED_LAYOUT : undefined;
}

export interface SetupGardenResult {
  state: GardenState;
  layout: PlannerLayout;
  world: GardenWorld;
  present: GardenQuestion[];
}

/** Build the starter garden represented by a setup layout. */
export function createSetupGarden(
  seed: number, date: string, levels: readonly Points[], edition: GardenEdition, layout: PlannerLayout,
): SetupGardenResult {
  const questions = gardenEditionQuestions(edition);
  const enabled = edition.allowsPointLevels
    ? edition.pointLevels.filter(level => levels.includes(level))
    : gardenStartingPointLevels(edition);
  const state: GardenState = {
    ...createGarden(seed, date, enabled.length ? enabled : edition.pointLevels, questions, edition.id === 'jbq' ? undefined : edition.id),
    edition: 'phaser', worldLayout: 'regional',
  };
  const world = gardenWorldFromLayout(layout, { seed, questions, schedule: JBQ_SCHEDULE, edition });
  const tiles = new Map(world.tiles.flatMap(tile => tile.question ? [[tile.question.id, tile] as const] : []));
  const present = questions.filter(question => tiles.has(question.id));
  const starters = starterQuestions(String(seed), present, state.enabled);
  starters.forEach((question, index) => {
    const plant = state.plants[question.id];
    plant.state = STARTER_STAGES[index % STARTER_STAGES.length];
    plant.kind = nativeGardenPlant(tiles.get(question.id)!);
  });
  unlockCompletedRegions(state, present);
  state.position = `${world.origin.q},${world.origin.r}`;
  return { state, layout, world, present };
}

/** Preserve progress when reshaping within an edition; switching editions starts a new garden.
 * Reshaping needs no world: `prepareGardenImport` already repositions the player at the new
 * home, and generating one here would rebuild every tile for a result nobody reads. */
export function rebuildSetupGarden(
  existing: GardenState, layout: PlannerLayout, levels: readonly Points[], edition: GardenEdition, seed: number, date: string,
): { state: GardenState; layout: PlannerLayout } {
  if ((existing.questionSet ?? 'jbq') !== edition.id) return createSetupGarden(seed, date, levels, edition, layout);
  const prepared = prepareGardenImport(existing, JSON.stringify(layout));
  const enabled = edition.allowsPointLevels
    ? edition.pointLevels.filter(level => levels.includes(level))
    : gardenStartingPointLevels(edition);
  const nextEnabled = enabled.length ? enabled : edition.pointLevels;
  const sameLevels = prepared.state.enabled.length === nextEnabled.length && prepared.state.enabled.every(level => nextEnabled.includes(level));
  if (!sameLevels) setAllowance(prepared.state, nextEnabled, gardenEditionQuestions(edition));
  return { state: prepared.state, layout: prepared.layout };
}
