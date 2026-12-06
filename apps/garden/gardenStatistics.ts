import type { GardenQuestion, GardenState, PlantState } from './rules';
import { GARDEN_PLANT_SPECIES, gardenSpeciesName, type GardenPlantCategory } from './plantAssets';

export interface GardenRegionStatistics {
  region: string;
  developed: number;
  total: number;
  actions: number;
  development: number;
}

export interface FavoritePlantStatistics {
  category: GardenPlantCategory;
  species?: string;
  name: string;
  count: number;
}

export interface GardenStatistics {
  regions: GardenRegionStatistics[];
  completedRegions: number;
  development: number;
  maturity: number;
  activeRegion?: GardenRegionStatistics;
  favorites: FavoritePlantStatistics[];
  favoritePlant?: FavoritePlantStatistics;
  planted: number;
  mature: number;
  wilted: number;
}

const categoryOf = (variety: string): GardenPlantCategory | undefined =>
  (Object.keys(GARDEN_PLANT_SPECIES) as GardenPlantCategory[]).find(category =>
    (GARDEN_PLANT_SPECIES[category] as readonly string[]).includes(variety));

const stage: Record<PlantState, number> = { wild: 0, seedling: 1, young: 2, wilting: 0, mature: 3 };
const effectiveStage = (plant: GardenState['plants'][number]) =>
  plant.state === 'wilting' ? stage[plant.wiltedFrom ?? 'seedling'] : stage[plant.state];
const compareRegion = (a: string, b: string) => a.localeCompare(b);

/** Derive profile statistics from the current garden and its actually placed study questions. */
export function gardenStatistics(
  state: GardenState, questions: readonly GardenQuestion[],
  varietyFor = (question: GardenQuestion) => state.plants[question.id].kind.variety,
): GardenStatistics {
  const enabled = questions.filter(question => state.enabled.includes(question.points));
  const byRegion = new Map<string, GardenQuestion[]>();
  for (const question of enabled) {
    const group = byRegion.get(question.region) ?? [];
    group.push(question);
    byRegion.set(question.region, group);
  }

  const regions = [...byRegion].map(([region, rows]) => {
    const developed = rows.filter(question => (state.plants[question.id]?.state ?? 'wild') !== 'wild').length;
    const actions = rows.reduce((total, question) => total + (state.progress[question.id]?.quoteIndex ?? 0), 0);
    return { region, developed, total: rows.length, actions,
      development: rows.length ? developed / rows.length : 0 };
  }).sort((a, b) => compareRegion(a.region, b.region));

  const plants = enabled.flatMap(question => {
    const plant = state.plants[question.id];
    return plant && plant.state !== 'wild' ? [{ question, plant }] : [];
  });
  const mature = plants.filter(({ plant }) => plant.state === 'mature').length;
  const wilted = plants.filter(({ plant }) => plant.state === 'wilting').length;
  const maturity = plants.length
    ? plants.reduce((sum, { plant }) => sum + effectiveStage(plant), 0) / (plants.length * 3)
    : 0;
  const activeRegion = [...regions].filter(region => region.actions > 0)
    .sort((a, b) => b.actions - a.actions || compareRegion(a.region, b.region))[0];

  const counts = new Map<string, { category: GardenPlantCategory; count: number }>();
  for (const { question } of plants) {
    const variety = varietyFor(question);
    const category = categoryOf(variety);
    if (!category) continue;
    const prior = counts.get(variety);
    counts.set(variety, { category, count: (prior?.count ?? 0) + 1 });
  }
  const favorites = (['flower', 'shrub', 'tree'] as const).map(category => {
    const favorite = [...counts].filter(([, value]) => value.category === category)
      .sort(([nameA, a], [nameB, b]) => b.count - a.count || nameA.localeCompare(nameB))[0];
    return favorite
      ? { category, species: favorite[0], name: gardenSpeciesName(favorite[0]), count: favorite[1].count }
      : { category, name: category === 'shrub' ? 'Bushes' : `${category[0].toUpperCase()}${category.slice(1)}s`, count: 0 };
  });

  const favoritePlant = favorites.filter(favorite => favorite.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  const totalQuestions = enabled.length;
  const developed = regions.reduce((sum, region) => sum + region.developed, 0);
  return { regions, completedRegions: regions.filter(region => region.total > 0 && region.developed === region.total).length,
    development: totalQuestions ? developed / totalQuestions : 0, maturity, activeRegion,
    favorites, favoritePlant, planted: plants.length, mature, wilted };
}
