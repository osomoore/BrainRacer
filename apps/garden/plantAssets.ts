import type { Theme } from './palette';

export type PlantAssetTier = 'map' | 'panel';
export type PlantArtStage = 'wild' | 'seedling' | 'young' | 'mature';
export const PLANT_ILLUSTRATION_FRAME = 'specimen';

export type PlantArtAxis = Theme | 'natural' | 'fall' | 'snow';

/** Species currently selected by GardenWorld's native plant generator. */
export const GARDEN_PLANT_SPECIES = {
  flower: ['tiger-lily', 'sunflower', 'tulip', 'daffodil', 'iris', 'bluebells', 'daisy', 'morning-glory', 'bleeding-heart', 'foxglove'],
  shrub: ['lilac', 'forsythia', 'hydrangea', 'rose', 'spirea', 'butterfly-bush', 'rhododendron', 'smokebush', 'buttonbush', 'bottlebrush'],
  tree: ['maple', 'oak', 'weeping-willow', 'birch', 'spruce', 'pine', 'cherry-blossom', 'magnolia', 'poplar', 'palm', 'baobab'],
} as const;
export type GardenPlantCategory = keyof typeof GARDEN_PLANT_SPECIES;
export type GardenPlantSpecies = (typeof GARDEN_PLANT_SPECIES)[GardenPlantCategory][number];
const speciesCategory = new Map<string, GardenPlantCategory>([
  ...GARDEN_PLANT_SPECIES.flower.map(species => [species, 'flower'] as const),
  ...GARDEN_PLANT_SPECIES.shrub.map(species => [species, 'shrub'] as const),
  ...GARDEN_PLANT_SPECIES.tree.map(species => [species, 'tree'] as const),
]);
const categoryPoints: Record<GardenPlantCategory, 10 | 20 | 30> = { flower: 10, shrub: 20, tree: 30 };

export function gardenPlantCategory(species: string, fallback: GardenPlantCategory): GardenPlantCategory {
  return speciesCategory.get(species) ?? fallback;
}

export function gardenPlantPoints(species: string, fallback: 10 | 20 | 30): 10 | 20 | 30 {
  const fallbackCategory = fallback === 10 ? 'flower' : fallback === 20 ? 'shrub' : 'tree';
  return categoryPoints[gardenPlantCategory(species, fallbackCategory)];
}

// The display names match the original prompts in tools/garden/sprite-lab/render_catalog.py.
export const GARDEN_PLANT_NAMES = {
  'lilac': 'Lilac',
  'forsythia': 'Forsythia',
  'hydrangea': 'Hydrangea',
  'rose': 'Rose',
  'spirea': 'Spirea',
  'butterfly-bush': 'Butterfly Bush',
  'rhododendron': 'Rhododendron',
  'smokebush': 'Smokebush',
  'buttonbush': 'Buttonbush',
  'bottlebrush': 'Bottlebrush',
  'tiger-lily': 'Tiger Lily',
  'sunflower': 'Sunflower',
  'tulip': 'Tulip',
  'daffodil': 'Daffodil',
  'iris': 'Iris',
  'bluebells': 'Bluebells',
  'daisy': 'Daisy',
  'morning-glory': 'Morning Glory',
  'bleeding-heart': 'Bleeding Heart',
  'foxglove': 'Foxglove',
  'maple': 'Maple',
  'oak': 'Oak',
  'weeping-willow': 'Weeping Willow',
  'birch': 'Birch',
  'spruce': 'Spruce',
  'pine': 'Pine',
  'cherry-blossom': 'Cherry Blossom',
  'magnolia': 'Magnolia',
  'poplar': 'Poplar',
  'palm': 'Palm',
  'baobab': 'Baobab',
} satisfies Record<GardenPlantSpecies, string>;

export function gardenSpeciesName(species: string): string {
  return Object.hasOwn(GARDEN_PLANT_NAMES,species)
    ? GARDEN_PLANT_NAMES[species as GardenPlantSpecies]
    : species.replaceAll('-',' ').replace(/\b\w/g,letter=>letter.toUpperCase());
}

const FLOWERING = new Set<string>([...GARDEN_PLANT_SPECIES.flower, ...GARDEN_PLANT_SPECIES.shrub, 'cherry-blossom', 'magnolia']);
export function plantArtAxis(species: string, theme: Theme): PlantArtAxis {
  return FLOWERING.has(species) ? theme : 'natural';
}

/** Stable, small hash: one tile keeps this variant at every growth stage. */
export function plantVariantForQuestion(questionId: number): number {
  let hash = questionId | 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return (hash % 4) + 1;
}

export function plantArtKey(stage: PlantArtStage, tier: PlantAssetTier, axis: PlantArtAxis, species: string, variant = 1): string {
  return `garden/plant/${stage}/${tier}/${axis}/${species}/v${variant}`;
}
export function gardenAtlasKey(theme: Theme): string { return `garden/atlas/${theme}`; }
/** Relative, not root-absolute: GitHub Pages serves the game from /BrainRacer/, so a
 * leading slash resolves off the site root and 404s. Audio loads the same way. */
export function gardenAtlasUrl(theme: Theme, extension: 'png' | 'json'): string {
  return `garden/atlases/${theme}.${extension}`;
}
/** A missing variant uses v1; absent stage art returns undefined for procedural drawing. */
export function resolvePlantArtKey(
  stage: PlantArtStage, tier: PlantAssetTier, axis: PlantArtAxis, species: string, variant: number,
  exists: (key: string) => boolean,
): string | undefined {
  const requested = plantArtKey(stage, tier, axis, species, variant);
  if (exists(requested)) return requested;
  const first = plantArtKey(stage, tier, axis, species, 1);
  return exists(first) ? first : undefined;
}
export function maturePlantArtKey(tier: PlantAssetTier, theme: Theme, species: string, variant = 1): string {
  return plantArtKey('mature', tier, plantArtAxis(species, theme), species, variant);
}
