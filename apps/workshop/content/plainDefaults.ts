import type { VariantId } from '../core/types';

/** Parts that are on every new build and have no effect; practice cards must never ask for these. */
export const RACE_PLAIN_DEFAULTS: readonly VariantId[] = [
  'wheels.road', 'engine.small', 'gears.easy', 'springs.soft', 'bumpers.small', 'body.car', 'shape.boxy', 'extra.none',
];

export const DINO_PLAIN_DEFAULTS: readonly VariantId[] = ['claws.small', 'head.round', 'tail.short'];
