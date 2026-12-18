import type Phaser from 'phaser';
import type { WorldContext, WorldPlayer } from '../core/runtime';
import type { ActivityKind, ItemId } from '../core/types';
import { questItemTexture } from '../hud/questItemArt';

export interface WorldShape {
  key: string;
  w: number;
  h: number;
  part: string;
  aspect: string;
  subject: string;
  terrainColor: string;
  bake(scene: Phaser.Scene): string | Promise<string>;
}

// Representative surface swatches from render/terrainBake.ts for the vote page.
export const terrain = {
  grass: '#86ad5b', leaves: '#4a844c', sand: '#deb472', snow: '#dfeff4', ice: '#8fcbda',
  mud: '#a2744d', rock: '#a29784', water: '#57b2b5', spring: '#5bb99b', cliff: '#79564c', path: '#c99c64',
};

const items = {
  rock: ['a small rough gray stone', terrain.rock],
  mudPie: ['a flat round mud patty dotted with little pebbles', terrain.mud],
  shell: ['a pink fan-shaped scallop shell with radiating ribs', terrain.sand],
  pinecone: ['a golden brown pinecone lying on the ground', terrain.leaves],
  snowball: ['a round white snowball', terrain.snow],
  cactusFlower: ['a five-petaled pink cactus blossom', terrain.sand],
  fern: ['a fresh green fern frond lying flat', terrain.leaves],
  crystal: ['a small faceted blue crystal', terrain.rock],
  feather: ['a cream feather lying flat', terrain.grass],
  egg: ['a pale speckled egg lying on the ground', terrain.grass],
  duck: ['a yellow duckling, with back, wings and beak visible from overhead', terrain.water],
  lamb: ['a little cream lamb, with woolly back and ears visible from overhead', terrain.grass],
} satisfies Partial<Record<ItemId, [string, string]>>;

const badges = {
  duckParade: ['a yellow duck motif', terrain.water],
  hideSeek: ['a green leaf motif', terrain.leaves],
  ringJump: ['a golden ring and star motif', terrain.rock],
  boulderPush: ['a faceted gray boulder motif', terrain.rock],
  fruitShake: ['a red apple motif', terrain.leaves],
  digSpot: ['a small shovel motif lying flat', terrain.mud],
  islandSwim: ['a little sand island and blue wave motif', terrain.water],
  gateDash: ['a pair of racing post tops linked by a stripe motif', terrain.path],
  lanternCave: ['a golden lantern cap motif', terrain.cliff],
  herdSheep: ['a white woolly sheep motif', terrain.grass],
} satisfies Record<ActivityKind, [string, string]>;

async function bakeBadge(scene: Phaser.Scene, kind: ActivityKind): Promise<string> {
  const { markSite } = await import('../activities/kit/markers');
  // The live site baker uses one marker per player. Export needs just one and no gameplay state.
  const ctx: Pick<WorldContext, 'scene' | 'players' | 'showOnlyTo'> = { scene, players: [{} as WorldPlayer], showOnlyTo() {} };
  const marker = markSite(ctx as WorldContext, { id: kind, kind, at: { x: 0, y: 0 }, radius: 32, targets: [], needs: [], stars: 0 });
  marker.destroy();
  return `world-activity-${kind}`;
}

/** Register an additional baked prop here with its runtime key, pixel size, and existing code baker. */
export const extraWorldShapes: readonly WorldShape[] = [
  ...Object.entries(items).map(([item, [subject, terrainColor]]) => ({
    key: `world-quest-item:${item}`, w: 96, h: 96, part: item, aspect: 'quest-item', terrainColor,
    subject: `${subject}, centered inside a round dark blue token with a gold border`,
    bake: (scene: Phaser.Scene) => questItemTexture(scene, item as keyof typeof items),
  })),
  ...Object.entries(badges).map(([kind, [subject, terrainColor]]) => ({
    key: `world-activity-${kind}`, w: 64, h: 64, part: kind, aspect: 'activity-badge', terrainColor,
    subject: `a flat dark green round enamel activity badge with a gold rim and ${subject}`,
    bake: (scene: Phaser.Scene) => bakeBadge(scene, kind as ActivityKind),
  })),
];
