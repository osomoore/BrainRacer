import type { HorseCoat } from '../../../shared/horse-renderer/horseBatch';

const coats = {
  chestnut: { coat: 0xb45e37, mane: 0x432b28, markings: 'stockings' },
  buckskin: { coat: 0xd7ac6d, mane: 0x412c23, markings: 'solid' },
  grey: { coat: 0xc9c6c4, mane: 0x65626a, markings: 'dapple' },
  seal: { coat: 0x493b3b, mane: 0x272127, markings: 'blaze' },
  pinto: { coat: 0x995a3d, mane: 0x523a34, markings: 'pinto' },
  flaxen: { coat: 0xc4803f, mane: 0xf2d29a, markings: 'stockings' },
  blueRoan: { coat: 0x777e8d, mane: 0x363643, markings: 'dapple' },
  bay: { coat: 0x80513d, mane: 0x332827, markings: 'solid' },
  redRoan: { coat: 0xb98379, mane: 0x633f37, markings: 'dapple' },
  black: { coat: 0x372f3e, mane: 0x201c26, markings: 'stockings' },
  ivory: { coat: 0xe3d7c0, mane: 0xa69487, markings: 'solid' },
  golden: { coat: 0xdba94e, mane: 0xf3d9a7, markings: 'blaze' },
} as const satisfies Record<string, Omit<HorseCoat, 'flow'>>;

type CoatName = keyof typeof coats;
const coatDescriptions: Record<CoatName, string> = {
  chestnut: 'chestnut with stockings', buckskin: 'buckskin', grey: 'dapple grey', seal: 'seal brown with a blaze',
  pinto: 'pinto', flaxen: 'flaxen chestnut', blueRoan: 'blue roan', bay: 'bay',
  redRoan: 'red roan', black: 'black with stockings', ivory: 'ivory', golden: 'golden with a blaze',
};

interface HorseLook extends HorseCoat {
  width: number;
  height: number;
  length: number;
  description: string;
}

// Size still comes from the simulation radius. These ratios shape the silhouette within it.
const tiers = [
  { through: 9, width: 0.89, height: 0.86, length: 0.95, flow: -0.45, coats: ['chestnut', 'buckskin', 'grey', 'seal'] },
  { through: 19, width: 0.92, height: 0.92, length: 0.97, flow: -0.25, coats: ['bay', 'grey', 'pinto', 'flaxen'] },
  { through: 39, width: 0.94, height: 0.97, length: 0.99, flow: 0.02, coats: ['chestnut', 'ivory', 'pinto', 'blueRoan'] },
  { through: 69, width: 0.96, height: 1.02, length: 1.00, flow: 0.29, coats: ['redRoan', 'flaxen', 'grey', 'seal'] },
  { through: 109, width: 0.98, height: 1.07, length: 1.00, flow: 0.57, coats: ['bay', 'black', 'golden', 'ivory'] },
  { through: Infinity, width: 1.00, height: 1.12, length: 1.00, flow: 0.88, coats: ['black', 'golden', 'ivory', 'chestnut'] },
] as const satisfies readonly {
  through: number; width: number; height: number; length: number; flow: number; coats: readonly CoatName[];
}[];

const looks = tiers.map(({ width, height, length, flow, coats: palette }) =>
  palette.map(name => ({ ...coats[name], description: coatDescriptions[name], width, height, length, flow })));

export function wildHorseLook(number: number, id: number): HorseLook {
  const palette = looks[tiers.findIndex(tier => number <= tier.through)];
  // Offset the four coats by number so a run of consecutive IDs can still show a mixed herd.
  return palette[(id + Math.floor(number / 2)) % palette.length];
}

export const riderHorseLooks: readonly HorseLook[] = [
  { ...coats.bay, description: coatDescriptions.bay, width: 1, height: 1, length: 1, flow: 0 },
  { ...coats.buckskin, description: coatDescriptions.buckskin, width: 1, height: 1, length: 1, flow: 0 },
];
