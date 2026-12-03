import type { Theme } from './palette';

export type PlantAssetTier = 'map' | 'panel';

/** Species currently selected by GardenWorld's native plant generator. */
export const GARDEN_PLANT_SPECIES = {
  flower: ['tiger-lily', 'sunflower', 'tulip', 'daffodil', 'iris', 'bluebells', 'daisy', 'morning-glory', 'bleeding-heart', 'foxglove'],
  shrub: ['lilac', 'forsythia', 'hydrangea', 'rose', 'spirea', 'butterfly-bush', 'rhododendron', 'smokebush', 'buttonbush', 'bottlebrush'],
  tree: ['maple', 'oak', 'weeping-willow', 'birch', 'spruce', 'pine', 'cherry-blossom', 'magnolia', 'poplar', 'palm', 'baobab'],
} as const;

export type GardenPlantCategory = keyof typeof GARDEN_PLANT_SPECIES;
export type GardenPlantSpecies = (typeof GARDEN_PLANT_SPECIES)[GardenPlantCategory][number];

export function maturePlantArtKey(tier: PlantAssetTier, theme: Theme, species: string): string {
  return `garden/plant/mature/${tier}/${theme}/${species}`;
}

export function maturePlantArtUrl(tier: PlantAssetTier, theme: Theme, species: string): string {
  return `/garden/plants/mature/${tier}/${theme}/${species}.png`;
}

/** Stable inventory for preloading: tier, then theme, then category/species order. */
export const MATURE_PLANT_ART = (['map', 'panel'] as const).flatMap(tier =>
  (['meadow', 'wetland', 'hills', 'woodland', 'rocky', 'sandy'] as const).flatMap(theme =>
    (Object.keys(GARDEN_PLANT_SPECIES) as GardenPlantCategory[]).flatMap(category =>
      GARDEN_PLANT_SPECIES[category].map(species => ({
        tier,
        theme,
        category,
        species,
        key: maturePlantArtKey(tier, theme, species),
        url: maturePlantArtUrl(tier, theme, species),
      })),
    ),
  ),
);
