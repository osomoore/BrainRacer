import type { HorseCoat } from '../../../shared/horse-renderer/horseBatch';
import { catalogHorse, horseCatalog } from '../catalog/catalog';
import { CATALOG_SIZE_SCALE } from '../config';

export interface HorseLook extends HorseCoat {
  width: number;
  height: number;
  length: number;
  size: number;
  description: string;
}

const bodyShape = {
  Standard: { width: 1, height: 1, length: 1, neck: 0 },
  Lean: { width: 0.86, height: 1.12, length: 1.05, neck: 0.35 },
  Elegant: { width: 0.95, height: 1.05, length: 1.01, neck: 1 },
  Heavy: { width: 1.27, height: 1.05, length: 1.12, neck: 0.30 },
  Pony: { width: 1.10, height: 0.77, length: 0.91, neck: 0.20 },
} as const;

const maneStyles = { Upright: -2, Short: -0.41, Normal: 0, Long: 0.73, Extravagant: 1.40 } as const;
const tailStyles = { Thin: -0.44, Normal: 0, Luxurious: 1.04 } as const;
const feathers = { None: 0, Light: 0.53, Heavy: 1.36 } as const;
const finishes = { normal: 0, glossy: 0.78, metallic: 1.65 } as const;
const patterns = ['solid', 'dark-points', 'pinto', 'leopard', 'blanket', 'dapple', 'roan', 'brindle', 'primitive-stripes', 'textured'];
const faceMarks = ['none', 'star', 'stripe', 'blaze'];
const legs = ['left-front', 'right-front', 'left-hind', 'right-hind'];
const rgb = (color: string) => Number.parseInt(color.slice(1), 16);

function patternVariant(variant: string): number {
  if (/splash|lower/.test(variant)) return 1;
  if (/sabino|ragged/.test(variant)) return 2;
  if (/hat|ears/.test(variant)) return 3;
  if (/fine|fleabite/.test(variant)) return 4;
  if (/snowflake|small/.test(variant)) return 5;
  if (/sparse|few/.test(variant)) return 6;
  if (/large-contrasting|chimera/.test(variant)) return 9;
  if (variant === 'curly-pinto') return 10;
  if (/large/.test(variant)) return 7;
  if (/ring|peacock/.test(variant)) return 8;
  return 0;
}

const looks = horseCatalog.map((horse): HorseLook => {
  const { appearance: a } = horse;
  const shape = bodyShape[horse.body];
  const legMarks = legs.reduce((packed, leg, index) => {
    const mark = a.legMarkings.find(value => value.startsWith(leg));
    return packed + (mark?.endsWith('stocking') ? 2 : mark ? 1 : 0) * 4 ** index;
  }, 0);
  return {
    ...shape, size: CATALOG_SIZE_SCALE[a.size], description: horse.recipe,
    coat: rgb(a.bodyColor), mane: rgb(a.maneColor), markings: 'solid', flow: 0,
    catalog: {
      tail: rgb(a.tailColor), feather: rgb(a.featheringColor),
      maneAccent: a.maneSecondaryColor ? rgb(a.maneSecondaryColor) : -1,
      tailAccent: a.tailSecondaryColor ? rgb(a.tailSecondaryColor) : -1,
      patternColor: rgb(a.patternColor), markingColor: rgb(a.markingsColor),
      pattern: patterns.indexOf(a.pattern), variant: patternVariant(a.patternVariant),
      face: faceMarks.indexOf(a.faceMarking), legs: legMarks,
      finish: finishes[a.finish], maneStyle: maneStyles[horse.mane], tailStyle: tailStyles[horse.tail],
      feathers: feathers[horse.feathering], neck: shape.neck,
    },
  };
});

export function horseName(number: number): string {
  return catalogHorse(number)?.name ?? `Horse ${number}`;
}

export function wildHorseLook(number: number): HorseLook {
  // The original number stays on the horse and its badges. Only the visual is reused.
  if (catalogHorse(number)) return looks[number - 1];
  return number > 100 ? looks[(number - 1) % looks.length] : looks[0];
}

export const riderHorseLooks: readonly HorseLook[] = [
  { coat: 0x80513d, mane: 0x332827, markings: 'solid', flow: 0, width: 1, height: 1, length: 1, size: 1, description: 'bay' },
  { coat: 0xd7ac6d, mane: 0x412c23, markings: 'solid', flow: 0, width: 1, height: 1, length: 1, size: 1, description: 'buckskin' },
];
