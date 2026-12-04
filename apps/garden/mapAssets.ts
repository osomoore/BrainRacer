import { DECORATIONS } from './art';

export const WATER_ART = ['water-sea', 'water-lake', 'water-river', 'water-shore', 'water-wet-sand', 'water-foam'] as const;
export const SEEDLING_ART = {10:'seedling-flower',20:'seedling-bush',30:'seedling-tree'} as const;
export const GARDEN_MAP_ART = [...WATER_ART, ...Object.values(SEEDLING_ART), ...DECORATIONS.map(type=>type.toLowerCase())];

export const gardenMapArtKey = (name: string) => `garden/map/${name}`;
export const gardenMapArtUrl = (name: string) => `garden/map/${name}.png`;
