import type { VariantId, WorkshopId } from '../core/types';

/** One useful, un-equipped part granted only when a workshop save is first created. */
export const STARTING_PARTS: Readonly<Record<WorkshopId, readonly VariantId[]>> = {
  race: ['wheels.mud'],
  dino: ['color.green'],
  faery: ['clothes.furCoat'],
};
