/**
 * Which coloured outline a region-ghosting hex draws. Regular JBQ colors by the
 * question's point value (10 green, 20 yellow, 30 red); the JBQ Basics editions
 * have a single fixed point value, so every hex would draw green there. Basics
 * instead cares about the reviewed Easy/Medium/Hard tier, already stored on the
 * tile as `plant.kind` by island generation (see `gardenPlantTier` in
 * `editions.ts`) — flower/shrub/tree map onto the same green/yellow/red. Falls
 * back to the point value for a tile with no `plant` (plaza and land tiles have
 * none, and are handled before this lookup runs).
 */
import type { GardenTile } from './world';

export type RegionOutlineStyle = '10' | '20' | '30' | 'plaza' | 'land';

const STYLE_BY_PLANT_KIND: Record<'flower' | 'shrub' | 'tree', '10' | '20' | '30'> = {
  flower: '10', shrub: '20', tree: '30',
};

export function regionOutlineStyle(tile: GardenTile): RegionOutlineStyle {
  if (tile.kind === 'decoration') return 'plaza';
  if (tile.kind === 'land') return 'land';
  if (tile.plant) return STYLE_BY_PLANT_KIND[tile.plant.kind];
  return String(tile.question?.points ?? 20) as '10' | '20' | '30';
}
