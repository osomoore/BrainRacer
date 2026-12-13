import type { PartSpec } from '../bake';
import type { Model } from '../../core/types';
import { wornExtras, wornHats, wornLanterns } from './accessories';
import { lineupParts, type FaeryView } from './lineupParts';
import { wornClothes, wornShoes, wornWings, type FaeryPaintPart } from './wornParts';

export const FAERY_WEARABLE_ASPECTS = ['clothes', 'wings', 'wand', 'shoes', 'lantern', 'head', 'extra'] as const;
export type FaeryWearableAspect = typeof FAERY_WEARABLE_ASPECTS[number];
export type FaeryWardrobe = Record<FaeryWearableAspect, string>;

export const FAERY_DEFAULT_WARDROBE: Readonly<FaeryWardrobe> = {
  clothes: 'clothes.leafDress', wings: 'wings.leaf', shoes: 'shoes.barefoot', wand: 'wand.sparkle',
  lantern: 'lantern.none', head: 'head.hair', extra: 'extra.none',
};

export function equippedWardrobe(model: Model): FaeryWardrobe {
  const wardrobe = { ...FAERY_DEFAULT_WARDROBE };
  for (const aspect of FAERY_WEARABLE_ASPECTS) wardrobe[aspect] = model[aspect] ?? wardrobe[aspect];
  return wardrobe;
}

export function wardrobePaintParts(view: FaeryView): FaeryPaintPart[] {
  return [
    ...wornClothes(view), ...wornWings(view), ...wornShoes(view),
    ...wornHats(view), ...wornLanterns(view), ...wornExtras(view),
  ];
}

/** Every wearable catalog choice resolves to a layer or an explicit built-in/empty state. */
export function faeryWardrobe(view: FaeryView) {
  const core = lineupParts(view);
  const gear: Readonly<Record<string, PartSpec | null>> = {
    'clothes.leafDress': core.leafDress,
    'clothes.furCoat': core.winterDress,
    'clothes.ballGown': core.ballGown,
    'wings.leaf': core.wings,
    'wings.dragonfly': core.dragonfly,
    'shoes.barefoot': null,
    'shoes.glass': core.glass,
    'lantern.none': null,
    'head.hair': null,
    'extra.none': null,
    ...Object.fromEntries(Object.entries(core.wands).map(([id, spec]) => [`wand.${id}`, spec])),
    ...Object.fromEntries(wardrobePaintParts(view).map(({ id, spec }) => [id, spec])),
  };
  return { core, gear };
}
