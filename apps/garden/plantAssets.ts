import type { Theme } from './palette';

export type PlantAssetTier = 'map' | 'panel';
export type PlantArtStage = 'wild' | 'seedling' | 'young' | 'mature';
export type PlantArtAxis = Theme | 'natural' | 'fall' | 'snow';

/** Species currently selected by GardenWorld's native plant generator. */
export const GARDEN_PLANT_SPECIES = {
  flower: ['tiger-lily', 'sunflower', 'tulip', 'daffodil', 'iris', 'bluebells', 'daisy', 'morning-glory', 'bleeding-heart', 'foxglove'],
  shrub: ['lilac', 'forsythia', 'hydrangea', 'rose', 'spirea', 'butterfly-bush', 'rhododendron', 'smokebush', 'buttonbush', 'bottlebrush'],
  tree: ['maple', 'oak', 'weeping-willow', 'birch', 'spruce', 'pine', 'cherry-blossom', 'magnolia', 'poplar', 'palm', 'baobab'],
} as const;
export type GardenPlantCategory = keyof typeof GARDEN_PLANT_SPECIES;
export type GardenPlantSpecies = (typeof GARDEN_PLANT_SPECIES)[GardenPlantCategory][number];

const FLOWERING = new Set<string>([...GARDEN_PLANT_SPECIES.flower, ...GARDEN_PLANT_SPECIES.shrub, 'cherry-blossom', 'magnolia']);
const THEMES: readonly Theme[] = ['meadow', 'wetland', 'hills', 'woodland', 'rocky', 'sandy'];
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
export function plantArtUrl(stage: PlantArtStage, tier: PlantAssetTier, axis: PlantArtAxis, species: string, variant = 1): string {
  return `/garden/plants/${stage}/${tier}/${axis}/${species}/v${variant}.png`;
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
export function maturePlantArtUrl(tier: PlantAssetTier, theme: Theme, species: string, variant = 1): string {
  return plantArtUrl('mature', tier, plantArtAxis(species, theme), species, variant);
}

/** Stable inventory for preloading: tier, axis, category/species order, then variant. */
const VARIANTS = [1, 2, 3, 4] as const;
const floweringAssets = THEMES.flatMap(theme => (Object.keys(GARDEN_PLANT_SPECIES) as GardenPlantCategory[]).flatMap(category =>
  GARDEN_PLANT_SPECIES[category].filter(species => FLOWERING.has(species)).flatMap(species => VARIANTS.map(variant => ({ tier: 'map' as const, theme, category, species, variant,
    key: maturePlantArtKey('map', theme, species, variant), url: maturePlantArtUrl('map', theme, species, variant) }))),
));
const naturalTreeAssets = GARDEN_PLANT_SPECIES.tree.filter(species => !FLOWERING.has(species)).flatMap(species => VARIANTS.map(variant => ({
  tier: 'map' as const, theme: 'meadow' as const, category: 'tree' as const, species, variant,
  key: maturePlantArtKey('map', 'meadow', species, variant), url: maturePlantArtUrl('map', 'meadow', species, variant),
})));
export const MATURE_PLANT_ART = [...floweringAssets, ...naturalTreeAssets];

/** Young map specimens use the same species axes and variants as mature art. */
export const YOUNG_PLANT_ART = MATURE_PLANT_ART.map(art => ({
  ...art,
  key: plantArtKey('young', 'map', plantArtAxis(art.species, art.theme), art.species, art.variant),
  url: plantArtUrl('young', 'map', plantArtAxis(art.species, art.theme), art.species, art.variant),
}));
