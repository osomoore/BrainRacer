import type { VariantId, WorkshopCatalog } from '../core/types';
import { DINO_PLAIN_DEFAULTS, RACE_PLAIN_DEFAULTS } from '../content/plainDefaults';

export function isPlainDefault(cat: WorkshopCatalog, id: VariantId): boolean {
  return (cat.id === 'race' ? RACE_PLAIN_DEFAULTS : DINO_PLAIN_DEFAULTS).includes(id);
}
