/** Faery Tale stats. Kids never see the numbers; requirements check them. */
import type { StatDef } from '../../core/types';

const s = (id: string, label: string, base: number): StatDef => ({ id, label, base, min: 0, max: 14 });

export const FAERY_STATS: readonly StatDef[] = [
  s('fly', 'Flying', 0),
  s('speed', 'Speed', 2),
  s('climb', 'Climbing', 1),
  s('swim', 'Swimming', 0),
  s('quiet', 'Quietness', 2),
  s('glow', 'Glow', 0),
  s('magic', 'Magic', 0),
  s('carry', 'Carrying', 1),
  s('style', 'Style', 1),
  s('song', 'Singing', 0),
  s('warmth', 'Warmth', 2),
  s('tough', 'Toughness', 1),
];
